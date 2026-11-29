import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/engine/constants';
import {
  CELL_KWH_PER_KG_WATER, electrolysis, fuelCell, HOP_DRY_KG, marsOxygen, methaneDemonstration,
  O2_CREW_DAY, propellantMass, resourceSol, ROVER_BIN_KG, ROVER_KWH_PER_EQUIVALENT_M, SPLIT_KWH_PER_KG,
} from '../src/engine/resourceFlows';
import { clock } from '../src/game/clock';
import { finishSurfaceHop } from '../src/game/surfaceHop';
import { plannedSurfaceTrip } from '../src/game/surfaceTravel';
import { generateSystem } from '../src/engine/system';
import { starAltitude } from '../src/engine/sky';
import { advanceEconomy, beginPlant, economyFor, economyHaul, fuelStores, operateMiner, rawRemaining, recoverRidgeCache, recoveryCell, unloadMiner } from '../src/game/economy';
import { advanceSurface, campDistances, depositsFor, spareFuel, SURFACE_RULES, terrainFor } from '../src/game/surface';
import { useGame, type GameState } from '../src/game/store';
import { scheduledEvents } from '../src/game/scheduledEvents';

const sys = generateSystem(316, 'navigator', 1);
const settings = { difficulty: 'navigator' as const, survival: false, freeRoam: true, formulas: true, sound: false };
function expedition(at = 0): GameState {
  useGame.getState().newGame(316, settings);
  const state = useGame.getState();
  const x = depositsFor(sys)[0].x;
  const camp = { ...campDistances(terrainFor(sys), x), landing: 'clean' as const, x };
  const s = { ...state, camp, phase: 'play' as const, surface: { ...state.surface, hopTank: 400, roverBattery: 60_000 } };
  return { ...s, surface: { ...s.surface, economy: economyFor(s, at) } };
}

const patchAt = (s: GameState, at: number, system = sys) => ({ ...s, ...advanceEconomy(s, system, at, true) });

describe('conserved resource flows', () => {
  it('recovers the reactant mass as water and returns less electricity than splitting it used', () => {
    const split = electrolysis(4, SPLIT_KWH_PER_KG * 3, 2, 4);
    expect(split.hydrogen + split.oxygen).toBeCloseTo(split.water);
    expect(split.water).toBeCloseTo(3);
    const cell = fuelCell(split.hydrogen, split.oxygen, 100, 10);
    expect(cell.water).toBeCloseTo(split.water);
    expect(cell.hydrogen).toBeCloseTo(split.hydrogen);
    expect(cell.oxygen).toBeCloseTo(split.oxygen);
    expect(cell.energy).toBeCloseTo(cell.water * CELL_KWH_PER_KG_WATER);
    expect(cell.energy).toBeLessThan(split.energy);
    expect(cell.heat).toBeGreaterThan(0);
  });

  it('stores the oxygen split from Mars air separately from the methane demonstration', () => {
    const air = marsOxygen(12, 2);
    expect(air.oxygen).toBe(1);
    expect(air.oxygen + air.exhaust).toBeCloseTo(air.co2);
    expect(methaneDemonstration(1, 0, 3).methane).toBe(0);
    const methane = methaneDemonstration(1, .22, 3);
    expect(methane.methane).toBeGreaterThan(.3);
    expect(methane.methane + methane.water).toBeCloseTo(methane.co2 + methane.hydrogen);
  });

  it('balances generation, load, and storage in a grid slice', () => {
    const start = expedition();
    const original = start.surface.economy!;
    const next = patchAt(start, HOUR / 4).surface.economy!;
    const { solar, reactor, served, curtailed } = next.lastGrid;
    expect(next.bank).toBeCloseTo(original.bank + (solar + reactor - served - curtailed) / 4);
    expect(next.trackerPowered).toBe(true);
  });

  it('respects the battery reserve and stops automatic trackers without electricity', () => {
    const base = expedition();
    const night = Array.from({ length: 96 }, (_, i) => i * HOUR / 4).find(at => starAltitude(sys, at + HOUR / 8, sys.site) < -.4)!;
    const economy = { ...base.surface.economy!, at: night, bank: 0, reactor: false, water: 30, order: beginPlant('hop', 10) };
    const s = { ...base, trackOn: true, surface: { ...base.surface, economy } };
    const after = patchAt(s, night + HOUR / 4);
    expect(after.surface.economy!.lastGrid.solar).toBe(0);
    expect(after.surface.economy!.trackerPowered).toBe(false);
    expect(after.surface.economy!.order?.produced).toBe(0);
    expect(after.surface.economy!.water).toBe(30);
    expect(after.surface.hopTank).toBeCloseTo(s.surface.hopTank);
  });

  it('delivers a batch through paused and resumed simulation with the right propellant mass', () => {
    const s = expedition();
    s.surface.economy = { ...s.surface.economy!, water: 100, order: { ...beginPlant('hop', 40), checkAt: DAY } };
    expect(scheduledEvents(s, 0).some(event => event.id === 'plant-check')).toBe(true);
    const once = patchAt(s, DAY);
    const resumed = patchAt(patchAt(s, DAY / 2), DAY);
    expect(once.surface.economy?.order).toBeNull();
    expect(scheduledEvents(once, 0).some(event => event.id === 'plant-check')).toBe(false);
    expect(once.surface.economy!.water).toBeCloseTo(60);
    expect(once.surface.economy!.water).toBeCloseTo(resumed.surface.economy!.water);
    expect(once.surface.economy!.bank).toBeCloseTo(resumed.surface.economy!.bank);
    expect(propellantMass(once.surface.hopTank, HOP_DRY_KG) - propellantMass(s.surface.hopTank, HOP_DRY_KG)).toBeCloseTo(40);
    expect(once.penaltyDv).toBe(s.penaltyDv);
  });

  it('obeys the main reserve policy and routes oxygen without spending launch fuel', () => {
    const s = expedition();
    s.penaltyDv = sys.fuelDv - 300;
    s.surface.fuelMade = Math.max(0, spareFuel(sys) * SURFACE_RULES.navigator.isruCap) - 2;
    s.surface.economy = { ...s.surface.economy!, water: 150, order: beginPlant('main', 50) };
    const filled = patchAt(s, DAY);
    expect(fuelStores(filled, sys).mainDv - fuelStores(s, sys).mainDv).toBeCloseTo(2);
    filled.surface.economy!.order = beginPlant('air', 12);
    const air = patchAt(filled, 2 * DAY);
    expect((air.survival.o2 - filled.survival.o2) * O2_CREW_DAY).toBeCloseTo(12);
    expect(air.surface.economy!.hydrogen).toBeGreaterThan(0);
    expect(air.penaltyDv).toBe(filled.penaltyDv);
    expect(air.survival.food).toBe(s.survival.food);
  });

  it('loses exposed buffer hydrogen only and never gives a physical economy a timed hop refill', () => {
    const s = expedition();
    s.surface.economy = { ...s.surface.economy!, hydrogen: 5, oxygen: 40 };
    const next = patchAt(s, DAY);
    expect(next.surface.economy!.hydrogen).toBeCloseTo(5 * (1 - .005) ** (DAY / resourceSol(sys)));
    expect(next.surface.economy!.oxygen).toBe(40);
    expect(next.surface.hopTank).toBeCloseTo(s.surface.hopTank);
    expect(advanceSurface(next, sys, 0, DAY).surface?.hopTank ?? next.surface.hopTank).toBeCloseTo(s.surface.hopTank);
  });

  it('moves raw material through the rover bin at a charge cost and removes it from the seam', () => {
    const s = expedition();
    const seam = depositsFor(sys)[0];
    const tracked = rawRemaining(s, seam);
    const dug = { ...s, ...operateMiner(s, seam, 0, 0, 800) };
    expect(dug.surface.economy!.bin).toBe(ROVER_BIN_KG);
    expect(dug.surface.roverBattery).toBeLessThan(s.surface.roverBattery);
    expect(rawRemaining(dug, seam)).toBe(tracked - ROVER_BIN_KG);
    const unloaded = { ...dug, ...unloadMiner(dug, 200) };
    expect(unloaded.surface.economy!.bin).toBeCloseTo(300);
    expect(unloaded.surface.economy!.water).toBeCloseTo(200 * seam.purity);
  });

  it('preserves surplus ice from older saves as sealed stock when the new water tank is full', () => {
    const s = expedition();
    s.surface = { ...s.surface, economy: undefined, iceLoads: 12, iceQueue: [{ source: 'starter', water: .8 }] };
    const e = economyFor(s, HOUR);
    expect(e.water).toBe(4000);
    expect(e.water + (e.sealedWater ?? 0)).toBeCloseTo((11 * .78 + .8) * ROVER_BIN_KG);
    expect(e.at).toBe(HOUR);
  });

  it('uses the field cell only for actual charge room and preserves recovered water', () => {
    const s = expedition();
    s.surface.roverX = s.camp!.x + 1000;
    const result = { ...s, ...recoveryCell(s, 1) };
    expect((result.surface.roverBattery - s.surface.roverBattery) * ROVER_KWH_PER_EQUIVALENT_M).toBeCloseTo(1);
    expect(result.surface.economy!.returnWater).toBeCloseTo(1 / CELL_KWH_PER_KG_WATER);
    expect(result.surface.economy!.cellHydrogen).toBeLessThan(s.surface.economy!.cellHydrogen);
    expect(result.surface.economy!.water).toBe(s.surface.economy!.water);
  });


  it('rejects a depleted automated drive on the permanent night side while charging a day-side itinerary', () => {
    const locked = generateSystem(623, 'navigator', 6);
    const dark = [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map(lon => ({ lat: 0, lon }))
      .find(site => starAltitude(locked, 0, site) < -.6)!;
    const night = { ...locked, site: dark };
    const day = { ...locked, site: { ...dark, lon: dark.lon + Math.PI } };
    const s = expedition();
    const route = (system: typeof locked) => plannedSurfaceTrip(s, system.seed, { ...terrainFor(system), height: () => 0 }, 0, 8000, 0, false,
      { sys: system, at: 0, camp: 0 });
    expect(route(night).reachable).toBe(false);
    expect(route(day).reachable).toBe(true);
    expect(route(day).chargeSeconds).toBeGreaterThan(0);
  });

  it('keeps a new-economy surface hop within its explicit launch-fuel approval', () => {
    const s = expedition();
    const from = s.camp!.x;
    const to = from + 1600;
    clock.t = HOUR;
    useGame.setState({ ...s, phase: 'hop', hop: { fromX: from, toX: to, cost: 430, budget: 470, launchFuel: 70 },
      surface: { ...s.surface, economy: { ...s.surface.economy!, at: HOUR }, hopTank: 400 } });
    finishSurfaceHop(sys, { end: to, spent: 430, seconds: 110, manual: true, clean: true });
    const finished = useGame.getState();
    expect(finished.surface.hopTank).toBeCloseTo(0);
    expect(finished.penaltyDv - s.penaltyDv).toBeCloseTo(30);
    expect(finished.surface.economy?.at).toBeLessThanOrEqual(clock.t);
    expect(clock.t).toBe(HOUR + 110);
  });

  it('runs repeated hauls from the actual settled charge and gates a single ridge reward', () => {
    const s = expedition();
    const seam = depositsFor(sys)[0];
    const trip = economyHaul(s, sys, seam, 0, 2)!;
    expect(trip.trip.energy).toBeGreaterThan(0);
    const after = { ...s, ...advanceSurface({ ...s, surface: { ...s.surface, task: trip } }, sys, 0, trip.done) };
    expect(after.surface.economy!.water).toBeCloseTo(ROVER_BIN_KG * seam.purity);
    expect(after.surface.task?.repeat).toBe(1);
    const ridge = { ...after, camp: { ...s.camp!, x: -27_000 }, surface: { ...after.surface, task: null, collected: ['clue-5'] } };
    expect(recoverRidgeCache(ridge, trip.done)).toEqual({});
    const reward = recoverRidgeCache({ ...ridge, logs: ['toolbox'] }, trip.done);
    expect(reward.surface?.economy?.ridgeCache).toBe(true);
    expect(reward.survival?.parts).toBe(ridge.survival.parts + 2);
    expect(reward.penaltyDv).toBeUndefined();
    expect(recoverRidgeCache({ ...ridge, logs: ['toolbox'], ...reward }, trip.done)).toEqual({});
  });
});
