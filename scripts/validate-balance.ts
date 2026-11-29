/** Reproducible surface and economy sample. Run with npm run validate:balance -- 30. */
import { flightAtmosphere } from '../src/engine/atmosphere';
import { DAY, G, HOUR } from '../src/engine/constants';
import { hopEstimate, hopParams } from '../src/engine/hop';
import { parallaxSite, surfaceGravity } from '../src/engine/measure';
import { regionalHop } from '../src/engine/regionalHop';
import { propellantDv, propellantMass, MAIN_DRY_KG, CELL_KWH_PER_KG_WATER, CELL_NET_LHV_EFFICIENCY, CELL_REACTANT_KWH_PER_KG, O2_CREW_DAY, SPLIT_KWH_PER_KG, ROVER_BIN_KG, ROVER_KWH_PER_EQUIVALENT_M } from '../src/engine/resourceFlows';
import { starAltitude } from '../src/engine/sky';
import { generateSystem } from '../src/engine/system';
import type { Difficulty, StarSystem } from '../src/engine/types';
import { advanceEconomy, beginPlant, economyFor, economyHaul } from '../src/game/economy';
import { opticalStatus } from '../src/game/observing';
import { makeShadowCapture, nextShadowNoon, northLimit, northSite } from '../src/game/shadowObservation';
import { campDistances, depositsFor, spareFuel, SURFACE_RULES, terrainFor } from '../src/game/surface';
import { freshSurvival, useGame, type GameState } from '../src/game/store';
import { chargeField, FIELD_WING_KW, plannedSurfaceTrip, remoteRoverTrip, roverRange, type RoverTrip } from '../src/game/surfaceTravel';

const n = Number(process.argv[2] ?? 30);
if (!Number.isInteger(n) || n < 1) throw new Error('Provide a positive sample count per difficulty.');
const modes: Difficulty[] = ['stargazer', 'cadet', 'navigator', 'astronomer', 'legend'];
const base = useGame.getState();
const hours = (trip: RoverTrip) => (trip.driveSeconds + trip.chargeSeconds) / HOUR;
const arrived = (trip: RoverTrip, at: number) => at + hours(trip) * HOUR;

function sampleState(sys: StarSystem, at = 0, survival = true) {
  const terrain = terrainFor(sys);
  const plain = terrain.features.find(site => site.kind === 'flat')!;
  const x = (plain.x0 + plain.x1) / 2;
  const s: GameState = { ...base, seed: sys.seed, chapter: sys.chapter, phase: 'play',
    settings: { ...base.settings, difficulty: sys.difficulty, survival },
    survival: freshSurvival(sys.lifeSupport / DAY), camp: { ...campDistances(terrain, x), x, landing: 'clean' },
    surface: { ...base.surface, hopTank: 0, roverBattery: roverRange(base) } };
  s.surface.economy = economyFor(s, at);
  return s;
}

function summary(values: number[], places = 0) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return '—';
  return [.1, .5, .9].map(p => {
    const position = (sorted.length - 1) * p;
    const i = Math.floor(position);
    const next = sorted[Math.min(i + 1, sorted.length - 1)];
    return (sorted[i] + (next - sorted[i]) * (position - i)).toFixed(places);
  }).join(' / ');
}

function batchTime(s: GameState, sys: StarSystem) {
  const economy = s.surface.economy!;
  let sim: GameState = { ...s, surface: { ...s.surface, economy: { ...economy, water: 100, order: beginPlant('hop', 100) } } };
  for (let at = HOUR; at <= (21 * DAY); at += HOUR) {
    sim = { ...sim, ...advanceEconomy(sim, sys, at, true) };
    const next = sim.surface.economy!;
    if (!next.order) return next.notice!.at / HOUR;
  }
  return Infinity;
}

console.log(`# Surface balance sample · seeds 1–${n} per mode`);
console.log('p10 / p50 / p90 use linear interpolation. Chapter 1 unless noted.');
console.log('\n| Mode | Total Δv km/s | Spare m/s | Top-up cap m/s | Life support d | Flown 5 km m/s | 5 km cost / spare % |');
console.log('|---|---|---|---|---|---|---|');
const economyRows: string[] = [];
const contextRows: string[] = [];
for (const mode of modes) {
  const dv: number[] = [], reserve: number[] = [], maxExtra: number[] = [], life: number[] = [], hop: number[] = [], ratio: number[] = [];
  const gravities: number[] = [], spareFraction: number[] = [], windowSlack: number[] = [];
  const hours100: number[] = [], water: number[] = [], bins: number[] = [], starterTime: number[] = [];
  let starterReachable = 0, fitsShort = 0, fits = 0, reachableCap = 0, successfulHops = 0;
  for (let seed = 1; seed <= n; seed++) {
    const sys = generateSystem(seed, mode);
    const s = sampleState(sys);
    const gravity = surfaceGravity(sys);
    const spare = Math.max(0, spareFuel(sys));
    const rules = SURFACE_RULES[mode];
    const cap = spare * rules.isruCap;
    const hopModel = hopParams(gravity, mode === 'stargazer' || mode === 'cadet', flightAtmosphere(!!sys.features.real));
    const flown = hopEstimate(hopModel, 5000).cost;
    fitsShort += Number(hopEstimate(hopModel, 2000).cost <= rules.hopTank);
    const mines = depositsFor(sys);
    const totalWater = mines.reduce((sum, seam) => sum + seam.loads * ROVER_BIN_KG * seam.purity, 0);
    const start = propellantMass(sys.fuelDv, MAIN_DRY_KG);
    gravities.push(gravity);
    spareFraction.push(100 * spare / sys.fuelDv);
    const last = sys.windows.at(-1);
    if (last !== undefined) windowSlack.push((sys.lifeSupport - last) / DAY);
    dv.push(sys.fuelDv / 1000);
    reserve.push(spare);
    maxExtra.push(cap);
    life.push(sys.lifeSupport / DAY);
    hop.push(flown);
    ratio.push(spare ? 100 * flown / spare : Infinity);
    successfulHops += Number(Number.isFinite(flown));
    fits += Number(flown <= rules.hopTank);
    reachableCap += Number(propellantDv(start + totalWater, MAIN_DRY_KG) - sys.fuelDv >= cap);
    water.push(totalWater / 1000);
    bins.push((propellantMass(sys.fuelDv + cap, MAIN_DRY_KG) - start) / (ROVER_BIN_KG * mines[0].purity));
    hours100.push(batchTime(s, sys));
    const haul = economyHaul(s, sys, mines[0], 0, 1);
    if (haul) {
      starterReachable++;
      starterTime.push(haul.done / HOUR);
    }
  }
  console.log(`| ${mode} | ${summary(dv, 2)} | ${summary(reserve)} | ${summary(maxExtra)} | ${summary(life)} | ${summary(hop)} | ${summary(ratio)} |`);
  contextRows.push(`| ${mode} | ${summary(gravities, 2)} | ${summary(spareFraction, 1)} | ${summary(windowSlack, 1)} |`);
  economyRows.push(`| ${mode} | ${summary(water, 1)} | ${summary(hours100, 1)} | ${starterReachable}/${n} (${summary(starterTime, 1)} h) | ${fitsShort}/${n} | ${fits}/${successfulHops} | ${summary(bins)} | ${reachableCap}/${n} |`);
}
console.log('\n| Mode | Theoretical regional water t | 100 kg hop batch h | First starter haul | 2 km fits stock | 5 km fits stock / successful previews | Starter-equivalent bins for cap | Regional water covers cap¹ |');
console.log('|---|---|---|---|---|---|---|---|');
economyRows.forEach(row => console.log(row));
console.log('¹ Assumes all regional deposits can be collected and processed. Power, travel, and storage may constrain the real result.');

console.log('\n| Mode | Surface gravity m/s² | Spare fraction of initial rating % | Slack from final generated window d |');
console.log('|---|---|---|---|');
contextRows.forEach(row => console.log(row));
console.log(`\nFuel-cell calibration: ${(100 * CELL_NET_LHV_EFFICIENCY).toFixed(1)}% electrical yield on hydrogen LHV, ${(CELL_REACTANT_KWH_PER_KG - CELL_KWH_PER_KG_WATER).toFixed(2)} kWh/kg rejected with liquid-water recovery, ${(100 * CELL_KWH_PER_KG_WATER / SPLIT_KWH_PER_KG).toFixed(1)}% electrical round-trip.`);

const benchmark = generateSystem(316, 'navigator');
const s = sampleState(benchmark);
const x = s.camp!.x;
const ctx = { sys: benchmark, at: 0, camp: x };
console.log('\n| Navigator seed 316 · 10 km east | Travel h | Solar stop h | Propulsion kWh | Outcome |');
console.log('|---|---|---|---|---|');
for (const rig of [false, true, 'cradle'] as const) {
  const route = plannedSurfaceTrip(s, benchmark.seed, terrainFor(benchmark), x, x + 10_000, s.surface.roverBattery, rig, ctx);
  const status = route.reachable === false ? `${route.blocked} at ${(route.stopX! / 1000).toFixed(2)} km` : 'reachable';
  console.log(`| ${rig === 'cradle' ? 'ship cradle' : rig ? 'habitat' : 'solo'} | ${(route.driveSeconds / HOUR).toFixed(2)} | ${(route.chargeSeconds / HOUR).toFixed(2)} | ${(route.energy * ROVER_KWH_PER_EQUIVALENT_M).toFixed(2)} | ${status} |`);
}
console.log('\nNavigator seed 316 regional previews (km / km/s / min with pad maneuver allowance).');
for (const distance of [50, 200, 500, 1000]) {
  const plan = regionalHop(benchmark.home.radius, G * benchmark.home.mass, distance * 1000, flightAtmosphere(false).rho0);
  if (plan) console.log(`${distance} / ${(plan.burn / 1000).toFixed(2)} / ${((plan.coast + 75) / 60).toFixed(2)}`);
}

console.log('\n| Campaign route (Navigator; depart after 24 h) | Count with round trip, observation and a later launch window | End-to-end d |');
console.log('|---|---|---|');
function itinerary(sys: StarSystem, s: GameState, heading: 'north' | 'parallax', distance: number, start: number) {
  const go = remoteRoverTrip(s, 0, distance, { sys, at: start, heading });
  if (go.reachable === false) return null;
  const reached = arrived(go, start);
  const site = heading === 'north' ? northSite(sys.site, distance, sys.home.radius) : parallaxSite(sys, sys.site, distance);
  let found: number | null = null;
  if (heading === 'north') {
    for (let at = nextShadowNoon(sys, reached); at !== null && at < Math.min(sys.lifeSupport, reached + sys.home.period); at = nextShadowNoon(sys, at + HOUR)) {
      const weather = opticalStatus(sys, s, at, 'view', { site });
      if (!weather.cloudy && !weather.flare && makeShadowCapture(sys, at, distance, 300, 'balance-sample')) {
        found = at;
        break;
      }
    }
  } else {
    for (let at = reached; at < sys.lifeSupport && found === null; at += HOUR) {
      if (opticalStatus(sys, s, at, 'parallax').ok && opticalStatus(sys, s, at, 'parallax', { site }).ok) found = at;
    }
  }
  if (found === null) return null;
  const remaining = (roverRange(s) - go.finalCharge) * ROVER_KWH_PER_EQUIVALENT_M;
  const parked = chargeField(s, sys, reached, site, FIELD_WING_KW, remaining, found - reached);
  const charge = Math.min(roverRange(s), go.finalCharge + parked.received / ROVER_KWH_PER_EQUIVALENT_M);
  const back = remoteRoverTrip({ ...s, surface: { ...s.surface, roverBattery: charge } }, distance, 0, { sys, at: found, heading });
  const home = arrived(back, found);
  if (back.reachable === false || !sys.windows.some(at => at >= home && at < sys.lifeSupport)) return null;
  return { home, found };
}

function routeCheck(chapter: number, heading: 'north' | 'parallax') {
  let reachable = 0, alternatives = 0;
  const times: number[] = [];
  for (let seed = 1; seed <= n; seed++) {
    const sys = generateSystem(seed, 'navigator', chapter);
    const start = DAY;
    const s = sampleState(sys, start);
    const primary = heading === 'north' ? Math.min(northLimit(sys), 850_000) : 1e6;
    let result = itinerary(sys, s, heading, primary, start);
    if (!result && heading === 'north') {
      for (const days of [1, 10, 40, 90]) {
        for (const baseline of [600_000, 400_000, 200_000]) {
          result = itinerary(sys, s, heading, Math.min(primary, baseline), DAY * days);
          if (result) break;
        }
        if (result) { alternatives++; break; }
      }
    }
    if (result) {
      reachable++;
      times.push((result.home - start) / DAY);
    }
  }
  return `${reachable}/${n}${alternatives ? ` (${alternatives} with a nearer station or later departure)` : ''} | ${summary(times, 1)}`;
}
console.log(`| Thick Air shadow station 850 km north or the site limit | ${routeCheck(3, 'north')} |`);
console.log(`| First Light 1,000 km parallax station | ${routeCheck(1, 'parallax')} |`);
console.log(`
Cabin oxygen accounting: ${O2_CREW_DAY.toFixed(4)} kg per ordinary crew-day.`);

const locked = generateSystem(623, 'navigator', 6);
const angles = Array.from({ length: 6 }, (_, i) => i * Math.PI / 3);
const dark = angles.map(lon => ({ lat: 0, lon })).find(site => starAltitude(locked, 0, site) < -.6)!;
const lit = { ...dark, lon: dark.lon + Math.PI };
const flat = { ...terrainFor(locked), height: () => 0 };
const solarBench = (site: typeof dark, charge: number) => plannedSurfaceTrip(sampleState(locked), locked.seed, flat, 0, 8_000, charge, false, { sys: { ...locked, site }, at: 0, camp: 0 });
const darkBench = solarBench(dark, 0), litBench = solarBench(lit, 0), carried = solarBench(dark, 80_000);
console.log(`Locked-world reference trip (8 km): dark depleted ${darkBench.blocked}; lit depleted ${(litBench.chargeSeconds/HOUR).toFixed(2)} h charging; dark with 6.40 kWh ${carried.reachable ? 'reachable' : 'unreachable'}.`);
