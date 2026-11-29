import { CREW, dutyOperator, type Voice } from './narrativeState';
import { DAY, DEG, HOUR } from '../engine/constants';
import {
  CAMP_CHARGER_KW, CO2_KWH_PER_KG_O2, CELL_KWH_PER_KG_WATER, electrolysis, fuelCell, H2_SHARE, HOP_DRY_KG, MAIN_DRY_KG,
  marsOxygen, matchedPropellant, O2_CREW_DAY, O2_SHARE, panelIrradiance, propellantDv, propellantMass,
  resourceSol, ROVER_BIN_KG, ROVER_KWH_PER_EQUIVALENT_M, SPLIT_KWH_PER_KG,
} from '../engine/resourceFlows';
import { coordinateAt, type IceDeposit } from '../engine/surfaceRegion';
import { parallaxSite } from '../engine/measure';
import { northSite } from './shadowObservation';
import { starAltitude } from '../engine/sky';
import type { Difficulty, StarSystem } from '../engine/types';
import { fieldNote } from './surfaceMissions';
import { depositsFor, remainingIce, spareFuel, SURFACE_RULES, terrainFor } from './surface';
import { chargeField, FIELD_WING_KW, fieldWingAt, plannedSurfaceTrip, roverRange, roverReserved } from './surfaceTravel';
import { inStorm, o2Rate } from './survival';
import type { GameState } from './store';

export type PlantTarget = 'hop' | 'main' | 'air' | 'buffer' | 'mars-air';
export interface PlantOrder { operator?: Voice; target: PlantTarget; amount: number; produced: number; checkAt?: number }
export type GridLoad = 'lifeSupport' | 'heater' | 'tracking' | 'greenhouse' | 'rover' | 'cleaning' | 'plant';
export interface LoadPower { requested: number; supplied: number }

export interface Economy {
  at: number;
  bank: number;
  dust: number;
  cabinC?: number;
  panelAngle: number | null;
  reactor: boolean;
  heater: boolean;
  trackerFeed: boolean;
  roverFeed: boolean;
  greenhouseFeed: boolean;
  autoClean: boolean;
  reserve: number;
  water: number;
  sealedWater?: number;
  bin: number;
  binWater: number;
  hydrogen: number;
  oxygen: number;
  airCapacity: number;
  cellHydrogen: number;
  cellOxygen: number;
  returnWater: number;
  cellHeat?: number;
  cellDelivered?: number;
  marsIntake?: number;
  marsExhaust?: number;
  order: PlantOrder | null;
  chargeCell: boolean;
  drilled: Record<string, number>;
  processed: number;
  ventedHydrogen?: number;
  ventInsteadOfStore?: boolean;
  ridgeCache?: boolean;
  notice?: { title: string; detail: string; at: number };
  trackerPowered: boolean;
  lastGrid: { solar: number; reactor: number; demand: number; served: number; curtailed: number; loads?: Partial<Record<GridLoad, LoadPower>> };
}

export const WATER_CAPACITY = 4000;
export const BUFFER_CAPACITY = 650;
export const CELL_CAPACITY = 2.5;
const MAX_STEP = 15 * 60;
const SAVE_STEP = 5 * 60;

export const ECONOMY_CONFIG: Record<Difficulty, { bank: number; solar: number; reactor: number; plant: number; loss: number; reserve: number }> = {
  stargazer: { bank: 320, solar: 98, reactor: 10, plant: 80, loss: 0, reserve: 18 },
  cadet: { bank: 280, solar: 80, reactor: 8, plant: 70, loss: 0, reserve: 19 },
  navigator: { bank: 220, solar: 67, reactor: 6, plant: 58, loss: .005, reserve: 25 },
  astronomer: { bank: 200, solar: 56, reactor: 5, plant: 48, loss: .01, reserve: 30 },
  legend: { bank: 180, solar: 50, reactor: 4.5, plant: 42, loss: .01, reserve: 34 },
};

const round2 = (n: number) => n.toFixed(2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function economyFor(s: GameState, at: number): Economy {
  const cfg = ECONOMY_CONFIG[s.settings.difficulty];
  const migrated = s.surface.iceQueue ?? [];
  const reserveWater = migrated.reduce((sum, load) => sum + load.water * ROVER_BIN_KG, 0) +
    Math.max(0, s.surface.iceLoads - migrated.length) * ROVER_BIN_KG * .78;
  return {
    at, bank: cfg.bank * s.survival.power / 100, dust: 0, cabinC: 18, panelAngle: s.settings.difficulty === 'stargazer' || s.settings.difficulty === 'cadet' ? null : 50 * DEG,
    reactor: true, heater: true, trackerFeed: true, roverFeed: true, greenhouseFeed: true,
    autoClean: s.settings.difficulty === 'stargazer' || s.settings.difficulty === 'cadet', reserve: cfg.reserve,
    water: Math.min(WATER_CAPACITY, reserveWater), sealedWater: Math.max(0, reserveWater - WATER_CAPACITY), bin: 0, binWater: 0, hydrogen: 0, oxygen: 0, airCapacity: (s.survival.o2 + 30) * O2_CREW_DAY,
    cellHydrogen: CELL_CAPACITY * H2_SHARE, cellOxygen: CELL_CAPACITY * O2_SHARE, returnWater: 0,
    order: null, chargeCell: false, drilled: {}, processed: 0, trackerPowered: true,
    lastGrid: { solar: 0, reactor: cfg.reactor, demand: 0, served: 0, curtailed: 0 },
  };
}

export function bufferForecast(e: Economy, difficulty: Difficulty) {
  return e.hydrogen * ECONOMY_CONFIG[difficulty].loss;
}

export function campGeneration(s: GameState, sys: StarSystem, e: Economy, at: number) {
  const cfg = ECONOMY_CONFIG[s.settings.difficulty];
  const deployed = s.phase !== 'hop' && !s.surface.tow && s.surface.task?.kind !== 'tow';
  const storm = s.settings.survival && inStorm(s.seed, Math.floor(at / DAY));
  return {
    solar: deployed ? cfg.solar * (s.survival.upgrades.includes('panels') ? 1.4 : 1) * panelIrradiance(sys, at, sys.site, e.panelAngle, storm, e.dust) : 0,
    reactor: deployed && e.reactor ? cfg.reactor : 0,
    storm, sunlight: starAltitude(sys, at, sys.site),
  };
}

export function fuelStores(s: GameState, sys: StarSystem) {
  const rule = SURFACE_RULES[s.settings.difficulty];
  const hopDv = s.surface.hopTank < 0 ? rule.hopTank : Math.max(0, s.surface.hopTank);
  const mainDv = Math.max(0, sys.fuelDv - s.penaltyDv);
  const topUpDv = Math.max(0, spareFuel(sys) * rule.isruCap - s.surface.fuelMade);
  const maxMainDv = sys.fuelDv + Math.max(0, spareFuel(sys) * rule.isruCap);
  return {
    hopDv, mainDv, topUpDv, hop: propellantMass(hopDv, HOP_DRY_KG), main: propellantMass(mainDv, MAIN_DRY_KG),
    hopCapacity: propellantMass(rule.hopTank, HOP_DRY_KG), mainCapacity: propellantMass(maxMainDv, MAIN_DRY_KG),
    mainPolicy: propellantMass(Math.min(mainDv + topUpDv, maxMainDv), MAIN_DRY_KG),
  };
}

export const rawRemaining = (s: Pick<GameState, 'surface'>, deposit: IceDeposit) =>
  remainingIce(s.surface, deposit) * ROVER_BIN_KG;

export function atMiningSite(s: GameState, deposit: IceDeposit, at: number) {
  const camp = s.camp?.x ?? 0;
  const rover = s.surface.roverX ?? camp;
  return !s.surface.task && !s.surface.manualDriving && !roverReserved(s, at) &&
    Math.abs(rover - deposit.x) <= deposit.width / 2;
}

export function miningEnergyPerKg(deposit: IceDeposit) {
  return (deposit.exposed ? .002 : .004 + deposit.depth * .002) * (.8 + deposit.purity * .4);
}

/** The first pass spends charge while the head moves or raw material enters the bin. */
export function operateMiner(s: GameState, deposit: IceDeposit, at: number, depth: number, rawRequested: number): Partial<GameState> {
  const e = s.surface.economy;
  if (!e || !atMiningSite(s, deposit, at) || !deposit.exposed && !s.surface.surveyed?.[deposit.id]?.cores.length) return {};
  const current = e.drilled[deposit.id] ?? 0;
  const charge = s.surface.roverBattery * ROVER_KWH_PER_EQUIVALENT_M;
  const advance = deposit.exposed ? 0 : Math.max(0, Math.min(depth - current, charge / 1.2));
  const cut = advance * 1.2;
  const reaches = deposit.exposed || current + advance >= deposit.depth;
  const cost = miningEnergyPerKg(deposit);
  const kg = reaches ? Math.max(0, Math.min(rawRequested, rawRemaining(s, deposit), ROVER_BIN_KG - e.bin, (charge - cut) / cost)) : 0;
  if (!advance && !kg) return {};
  const economy = { ...e, drilled: { ...e.drilled, [deposit.id]: current + advance }, bin: e.bin + kg, binWater: e.binWater + kg * deposit.purity };
  return { surface: { ...s.surface, economy, roverBattery: Math.max(0, (charge - cut - kg * cost) / ROVER_KWH_PER_EQUIVALENT_M),
    deposits: { ...s.surface.deposits, [deposit.id]: (s.surface.deposits?.[deposit.id] ?? 0) + kg / ROVER_BIN_KG } } };
}

export function unloadMiner(s: GameState, rawRequested = ROVER_BIN_KG) {
  const e = s.surface.economy;
  if (!e || (s.surface.roverX !== null && Math.abs(s.surface.roverX - (s.camp?.x ?? 0)) >= 200) || s.surface.task || !e.bin) return {};
  const transfer = Math.max(0, Math.min(e.binWater, e.binWater * rawRequested / e.bin, WATER_CAPACITY - e.water));
  const fraction = e.binWater ? transfer / e.binWater : 1;
  return { surface: { ...s.surface, economy: { ...e, water: e.water + transfer, bin: e.bin * (1 - fraction), binWater: e.binWater - transfer } } };
}

export function recoveryCell(s: GameState, kwh: number): Partial<GameState> {
  const e = s.surface.economy;
  if (!e || s.surface.task || s.surface.tow || s.surface.manualDriving || roverReserved(s, e.at)) return {};
  const cap = roverRange(s) * ROVER_KWH_PER_EQUIVALENT_M;
  const available = s.surface.roverBattery * ROVER_KWH_PER_EQUIVALENT_M;
  const result = fuelCell(e.cellHydrogen, e.cellOxygen, Math.min(kwh, cap - available), CELL_CAPACITY - e.returnWater);
  if (!result.water) return {};
  return { surface: { ...s.surface, roverBattery: (available + result.energy) / ROVER_KWH_PER_EQUIVALENT_M,
    economy: { ...e, cellHydrogen: Math.max(0, e.cellHydrogen - result.hydrogen), cellOxygen: Math.max(0, e.cellOxygen - result.oxygen),
      returnWater: e.returnWater + result.water, cellHeat: (e.cellHeat ?? 0) + result.heat, cellDelivered: (e.cellDelivered ?? 0) + result.energy } } };
}

function availablePlantKg(order: PlantOrder, e: Economy, stores: ReturnType<typeof fuelStores>, air: number) {
  const remaining = Math.max(0, order.amount - order.produced);
  if (order.target === 'air' || order.target === 'mars-air') return Math.min(remaining, Math.max(0, e.airCapacity - air));
  if (order.target === 'main') return Math.min(remaining, Math.max(0, stores.mainPolicy - stores.main));
  if (order.target === 'hop') return Math.min(remaining, Math.max(0, stores.hopCapacity - stores.hop));
  return Math.min(remaining, Math.max(0, BUFFER_CAPACITY - e.hydrogen / H2_SHARE), Math.max(0, BUFFER_CAPACITY - e.oxygen / O2_SHARE));
}

export function beginPlant(target: PlantTarget, amount: number): PlantOrder {
  return { target, amount: Math.max(0, amount), produced: 0 };
}

export function finishEconomyHaul(s: GameState, sys: StarSystem, depositId: string, raw: number, at: number) {
  const e = s.surface.economy;
  const deposit = depositsFor(sys).find(d => d.id === depositId);
  if (!e || !deposit || !deposit.exposed && !s.surface.surveyed?.[deposit.id]?.cores.length) return s.surface;
  const kg = Math.min(raw, rawRemaining(s, deposit), Math.max(0, (WATER_CAPACITY - e.water) / deposit.purity));
  if (!kg) return s.surface;
  return fieldNote({ ...s.surface, roverX: null, economy: { ...e, water: e.water + kg * deposit.purity },
    deposits: { ...s.surface.deposits, [deposit.id]: (s.surface.deposits?.[deposit.id] ?? 0) + kg / ROVER_BIN_KG } },
  at, 'Ice delivered', `${CREW[s.surface.task?.operator ?? 'echo'].name} · ${kg.toFixed(0)} kg raw material · ${(kg * deposit.purity).toFixed(0)} kg recovered water.`);
}

export interface TrackerPowerSpan { from: number; to: number; powered: boolean }

export function advanceEconomy(s: GameState, sys: StarSystem, at: number, force = false, trackerSpans?: TrackerPowerSpan[]): Partial<GameState> {
  const stored = s.surface.economy;
  if (!stored || at <= stored.at || !force && at - stored.at < SAVE_STEP) return {};
  const e = { ...stored };
  const cfg = ECONOMY_CONFIG[s.settings.difficulty];
  const stores = fuelStores(s, sys);
  let main = stores.main, hop = stores.hop, air = s.survival.o2 * O2_CREW_DAY;
  let rover = s.surface.roverBattery * ROVER_KWH_PER_EQUIVALENT_M;
  const roverCapacity = roverRange(s) * ROVER_KWH_PER_EQUIVALENT_M;
  let food = 0;
  const lossTime = resourceSol(sys);
  const parked = !s.surface.task && !s.surface.manualDriving && !s.surface.tow;
  const remoteMoving = s.rover.arriveAt > stored.at || s.northTrip.arriveAt > stored.at;
  const remoteParked = !remoteMoving && (s.rover.dist > 0 || s.northTrip.dist > 0);
  const docked = parked && s.surface.roverX === null && !roverReserved(s, stored.at);
  const roverX = s.surface.roverX ?? s.camp?.x ?? 0;
  const fieldSite = !parked || remoteMoving ? undefined :
    remoteParked ? s.northTrip.dist > 0 ? northSite(sys.site, s.northTrip.dist, sys.home.radius) : parallaxSite(sys, sys.site, s.rover.dist) :
    s.surface.roverX === null ? undefined : coordinateAt(sys, s.camp?.x ?? 0, roverX);
  const fieldKw = remoteParked ? FIELD_WING_KW : fieldWingAt(roverX);
  const trackerRequested = s.trackOn || s.moonTrackOn || s.trackGOn || s.sunCamOn;
  const canDeploy = s.phase !== 'hop' && !s.surface.tow && s.surface.task?.kind !== 'tow';
  for (let time = e.at; time < at;) {
    const end = Math.min(at, (Math.floor(time / MAX_STEP) + 1) * MAX_STEP);
    const h = (end - time) / HOUR;
    const mid = (Math.floor(time / MAX_STEP) + .5) * MAX_STEP;
    time = end;
    const grid = campGeneration(s, sys, e, mid);
    const dustGain = (grid.storm ? .11 : .006) * h / 24;
    if (canDeploy) e.dust = clamp(e.dust + dustGain, 0, .92);
    // Only exposed gaseous/liquid-hydrogen storage loses material in this model.
    e.hydrogen *= (1 - cfg.loss) ** (h * HOUR / lossTime);
    if (fieldSite && s.phase !== 'hop') rover = Math.min(roverCapacity, rover + fieldKw * panelIrradiance(sys, mid, fieldSite, null, grid.storm, 0) * h);
    if (!canDeploy) {
      e.lastGrid = { solar: 0, reactor: 0, demand: 0, served: 0, curtailed: 0 };
      e.trackerPowered = false;
      if (trackerRequested) trackerSpans?.push({ from: end - h * HOUR, to: end, powered: false });
      continue;
    }
    const production = (grid.solar + grid.reactor) * h;
    let bus = production + e.bank;
    let demand = 0;
    let served = 0;
    const loads: Partial<Record<GridLoad, LoadPower>> = {};
    const take = (load: GridLoad, need: number, protect: boolean) => {
      demand += need;
      const energy = Math.min(need, Math.max(0, bus - (protect ? e.reserve : 0)));
      bus -= energy;
      served += energy;
      loads[load] = { requested: need / h, supplied: energy / h };
      return energy;
    };
    const essential = (s.settings.survival ? 1.65 : .85) * h;
    const safe = take('lifeSupport', essential, false) >= essential - 1e-6;
    const ambient = grid.sunlight < 0 ? -34 : -9 + 8 * Math.sin(grid.sunlight);
    const cabin = e.cabinC ?? 18;
    const heat = cabin < 19 && e.heater ? take('heater', Math.min(2.1, Math.max(.4, (20 - cabin) * .33)) * h, false) : 0;
    e.cabinC = cabin + (ambient - cabin) * (1 - Math.exp(-h / 76)) + heat * .75;
    const thermalRate = e.cabinC < 8 ? .55 : 1;
    const tracker = (s.trackOn ? 1 : 0) + (s.moonTrackOn ? .75 : 0) + (s.trackGOn ? .7 : 0) + (s.sunCamOn ? .55 : 0);
    const tracking = e.trackerFeed && safe && (!trackerRequested || take('tracking', tracker * h, false) >= tracker * h - 1e-6);
    e.trackerPowered = tracking;
    if (trackerRequested) trackerSpans?.push({ from: end - h * HOUR, to: end, powered: tracking });
    if (s.settings.survival && e.greenhouseFeed && s.survival.greenhouseSince !== null && mid > s.survival.greenhouseSince + 30 * DAY &&
        take('greenhouse', 1.8 * h, true) >= 1.8 * h - 1e-6) food += .35 * h / 24 * thermalRate;
    if (docked && e.roverFeed && rover < roverCapacity) rover += take('rover', Math.min(CAMP_CHARGER_KW * h, roverCapacity - rover), true);
    if (e.autoClean && !grid.storm && e.dust > .14) {
      const cleaning = Math.min(h * .12, e.dust - .07);
      e.dust -= take('cleaning', cleaning * 3, true) / 3;
    }

    if (docked) {
      const water = Math.max(0, Math.min(e.returnWater, WATER_CAPACITY - e.water));
      e.water += water;
      e.returnWater -= water;
    }
    const room = CELL_CAPACITY - matchedPropellant(e.cellHydrogen, e.cellOxygen);
    if (docked && e.chargeCell && room > 1e-6) {
      const pairs = Math.max(0, Math.min(room, matchedPropellant(e.hydrogen, e.oxygen)));
      e.hydrogen -= pairs * H2_SHARE;
      e.oxygen -= pairs * O2_SHARE;
      e.cellHydrogen += pairs * H2_SHARE;
      e.cellOxygen += pairs * O2_SHARE;
    }
    const stocked = Math.max(0, Math.min(e.sealedWater ?? 0, WATER_CAPACITY - e.water));
    if (stocked) {
      e.water += stocked;
      e.sealedWater = (e.sealedWater ?? 0) - stocked;
    }
    const order = e.order;
    if (order) {
      const targetRoom = availablePlantKg(order, e, { ...stores, hop, main }, air);
      let mass = 0;
      if (order.target === 'mars-air') {
        if (sys.features.real) {
          const power = take('plant', Math.min(cfg.plant * thermalRate * h, targetRoom * CO2_KWH_PER_KG_O2), true);
          const intake = marsOxygen(power, targetRoom);
          mass = intake.oxygen;
          air += mass;
          e.marsIntake = (e.marsIntake ?? 0) + intake.co2;
          e.marsExhaust = (e.marsExhaust ?? 0) + intake.exhaust;
        }
      } else {
        const oxygenOnly = order.target === 'air';
        const buffered = Math.min(targetRoom, oxygenOnly ? e.oxygen : order.target === 'buffer' ? 0 : matchedPropellant(e.hydrogen, e.oxygen));
        if (oxygenOnly) e.oxygen -= buffered;
        else {
          e.hydrogen -= buffered * H2_SHARE;
          e.oxygen -= buffered * O2_SHARE;
        }
        const room = targetRoom - buffered;
        const usableWater = Math.min(e.water, oxygenOnly ? room / O2_SHARE : room);
        const power = take('plant', Math.min(cfg.plant * thermalRate * h, usableWater * SPLIT_KWH_PER_KG), true);
        const product = electrolysis(usableWater, power, usableWater * H2_SHARE, usableWater * O2_SHARE);
        e.water -= product.water;
        mass = buffered + (oxygenOnly ? product.oxygen : product.water);
        if (oxygenOnly) {
          air += mass;
          const stored = e.ventInsteadOfStore ? 0 : Math.min(product.hydrogen, Math.max(0, BUFFER_CAPACITY * H2_SHARE - e.hydrogen));
          e.hydrogen += stored;
          e.ventedHydrogen = (e.ventedHydrogen ?? 0) + product.hydrogen - stored;
        } else if (order.target === 'hop') hop += mass;
        else if (order.target === 'main') main += mass;
        else { e.hydrogen += product.hydrogen; e.oxygen += product.oxygen; }
      }
      e.processed += mass;
      const produced = order.produced + mass;
      e.order = targetRoom - mass <= 1e-6 ? null : { ...order, produced };
      if (!e.order) e.notice = { title: 'Plant order complete', detail: `${CREW[order.operator ?? 'echo'].name} · ${round2(produced)} kg delivered to ${order.target === 'mars-air' ? 'breathing oxygen' : order.target === 'air' ? 'breathing oxygen' : order.target === 'buffer' ? 'the plant buffer' : 'the ' + order.target + ' tank'}.`, at: end };
    }
    e.lastGrid = { solar: grid.solar, reactor: grid.reactor, demand: demand / h, served: served / h, curtailed: Math.max(0, bus - cfg.bank) / h, loads };
    e.bank = Math.min(cfg.bank, Math.max(0, bus));
  }
  const extraDv = Math.max(0, propellantDv(main, MAIN_DRY_KG) - stores.mainDv);
  e.at = at;
  const survival = { ...s.survival, o2: air / O2_CREW_DAY, food: s.survival.food + food, power: 100 * e.bank / cfg.bank };
  return { survival, penaltyDv: s.penaltyDv - extraDv,
    surface: { ...s.surface, economy: e, roverBattery: rover / ROVER_KWH_PER_EQUIVALENT_M,
      hopTank: propellantDv(hop, HOP_DRY_KG), fuelMade: s.surface.fuelMade + extraDv } };
}

export function addedAirDays(s: GameState, kg: number) {
  return kg / O2_CREW_DAY / o2Rate(s.survival);
}

export const cellEnergy = (e: Economy) => matchedPropellant(e.cellHydrogen, e.cellOxygen) * CELL_KWH_PER_KG_WATER;

export function previewPlant(s: GameState, sys: StarSystem, target: PlantTarget, at: number, requested?: number) {
  const economy = s.surface.economy;
  if (!economy) return { amount: 0, checkAt: at, complete: false, waterLimited: false, delivered: 0 };
  const stores = fuelStores(s, sys);
  const order = beginPlant(target, requested ?? Number.MAX_SAFE_INTEGER);
  const amount = availablePlantKg(order, economy, stores, s.survival.o2 * O2_CREW_DAY);
  const oxygenOnly = target === 'air';
  const buffer = oxygenOnly ? economy.oxygen : target === 'buffer' ? 0 : matchedPropellant(economy.hydrogen, economy.oxygen);
  const waterLimited = target !== 'mars-air' && buffer + (economy.water + (economy.sealedWater ?? 0)) * (oxygenOnly ? O2_SHARE : 1) < amount - 1e-3;
  const practical = waterLimited ? Math.min(amount, buffer + (economy.water + (economy.sealedWater ?? 0)) * (oxygenOnly ? O2_SHARE : 1)) : amount;
  let model = { ...s, surface: { ...s.surface, economy: { ...economy, at, order: beginPlant(target, practical) } } };
  let checkAt = at;
  if (practical < .001) return { amount, checkAt, complete: false, waterLimited, delivered: 0 };
  for (let i = 0; i < 21; i++) {
    checkAt += 8 * HOUR;
    const change = advanceEconomy(model, sys, checkAt, true);
    model = { ...model, ...change } as typeof model;
    const e = model.surface.economy;
    if (!e.order) return { amount, checkAt: e.notice?.at ?? checkAt, complete: !waterLimited, waterLimited, delivered: practical };
  }
  return { amount, checkAt, complete: false, waterLimited, delivered: model.surface.economy.order?.produced ?? practical };
}

/** Stages one bin. Later repeats are priced from the actual arrival charge and site sunlight. */
export function economyHaul(s: GameState, sys: StarSystem, deposit: IceDeposit, at: number, repeats: number) {
  const e = s.surface.economy;
  const camp = s.camp?.x ?? 0;
  if (!e || e.bin > .01 || !deposit.exposed && !s.surface.surveyed?.[deposit.id]?.cores.length) return null;
  const kg = Math.min(ROVER_BIN_KG, rawRemaining(s, deposit), Math.max(0, (WATER_CAPACITY - e.water) / deposit.purity));
  if (kg < .05) return null;
  const tr = terrainFor(sys);
  const context = { sys, at, camp };
  const out = plannedSurfaceTrip(s, sys.seed, tr, camp, deposit.x, s.surface.roverBattery, false, context);
  if (out.reachable === false) return null;
  const work = kg * (deposit.exposed ? .008 : .012 + .007 * deposit.depth) * HOUR;
  const mineral = kg * miningEnergyPerKg(deposit) + (deposit.exposed ? 0 : Math.max(0, deposit.depth - (e.drilled[deposit.id] ?? 0)) * 1.2);
  const site = coordinateAt(sys, camp, deposit.x);
  const reached = at + out.driveSeconds + out.chargeSeconds;
  const initialKwh = out.finalCharge * ROVER_KWH_PER_EQUIVALENT_M;
  const fieldCharge = chargeField(s, sys, reached, site, fieldWingAt(deposit.x), Math.max(0, mineral - initialKwh));
  const available = Math.min(roverRange(s), (initialKwh + fieldCharge.received) / ROVER_KWH_PER_EQUIVALENT_M);
  const miningCharge = mineral / ROVER_KWH_PER_EQUIVALENT_M;
  if (available + 1e-6 < miningCharge) return null;
  const back = plannedSurfaceTrip(s, sys.seed, tr, deposit.x, camp, Math.max(0, available - miningCharge), false,
    { ...context, payloadKg: kg, at: reached + fieldCharge.seconds + work });
  if (back.reachable === false) return null;
  const trip = { ...back, from: camp, to: camp, initialCharge: out.initialCharge, energy: out.energy + back.energy + miningCharge,
    driveSeconds: out.driveSeconds + back.driveSeconds, chargeSeconds: out.chargeSeconds + fieldCharge.seconds + back.chargeSeconds };
  return { kind: 'haul' as const, operator: dutyOperator(s, 'geology'), raw: kg, repeat: Math.max(1, Math.floor(repeats)), deposit: deposit.id, toX: deposit.x, trip,
    start: at, done: at + trip.driveSeconds + trip.chargeSeconds + work };
}

export const RIDGE_CACHE_WATER = 110;

export function ridgeCacheKnown(s: Pick<GameState, 'surface' | 'logs'>) {
  return s.logs.includes('toolbox') && s.surface.collected.some(id => id === 'halcyon-survey-cache' || id.startsWith('clue-'));
}

export function recoverRidgeCache(s: GameState, at: number): Partial<GameState> {
  const e = s.surface.economy;
  const camp = s.camp?.x ?? 0;
  const ridge = -27_000;
  const nearby = Math.min(Math.abs(camp - ridge), Math.abs((s.surface.roverX ?? camp) - ridge)) < 750;
  if (!e || e.ridgeCache || !ridgeCacheKnown(s) || !nearby || s.surface.task || roverReserved(s, at) ||
      e.water + RIDGE_CACHE_WATER > WATER_CAPACITY) return {};
  return { surface: fieldNote({ ...s.surface, economy: { ...e, ridgeCache: true, water: e.water + RIDGE_CACHE_WATER } },
    at, 'Halcyon service cache recovered', `${RIDGE_CACHE_WATER} kg sealed water and two spare parts. The launch reserve is unchanged.`),
    survival: { ...s.survival, parts: s.survival.parts + 2 } };
}
