import { describe, expect, it } from 'vitest';
import { DAY, DEG, HOUR } from '../src/engine/constants';
import { flightAtmosphere } from '../src/engine/atmosphere';
import { makeTerrain } from '../src/engine/descent';
import { hopEstimate, hopParams } from '../src/engine/hop';
import { allocateHopFuel, hopFuelUse, hopThrustScale, reserveDebit } from '../src/engine/hopFuel';
import { CELL_REACTANT_KWH_PER_KG, fuelCell, H2_SHARE, HOP_DRY_KG, MAIN_DRY_KG, O2_SHARE, propellantMass, ROVER_KWH_PER_EQUIVALENT_M } from '../src/engine/resourceFlows';
import { idealRoverRise, ROVER_RIG, roverForces, roverRoadEnergy, roverStep, WINCH_REACH_M, winchAnchor } from '../src/engine/roverMotion';
import { generateSystem } from '../src/engine/system';
import { clock } from '../src/game/clock';
import { makeShadowCapture, nextShadowGeometryWindow, nextShadowNoon } from '../src/game/shadowObservation';
import { finishSurfaceHop } from '../src/game/surfaceHop';
import { campDistances, terrainFor } from '../src/game/surface';
import { useGame } from '../src/game/store';
import { plannedSurfaceTrip } from '../src/game/surfaceTravel';
import { isCloudy } from '../src/game/survival';

describe('section 9 surface calibration', () => {
  const sys = generateSystem(316, 'navigator');
  const source = makeTerrain(316, 900);
  const flat = { ...source, height: () => 0, features: [] };

  it('counts packed rolling work and shows the increased cost of towing actual masses', () => {
    const drive = roverForces('plain', 0, 10, 'solo');
    const habitat = roverForces('plain', 0, 10, 'habitat');
    const cradle = roverForces('plain', 0, 10, 'cradle');
    expect(drive.rolling).toBeCloseTo(201.6);
    expect(roverRoadEnergy(drive, 1)).toBeCloseTo(1);
    expect(roverRoadEnergy(habitat, 1) * 10_000 * ROVER_KWH_PER_EQUIVALENT_M).toBeCloseTo(2.4);
    expect(roverRoadEnergy(cradle, 1) * 10_000 * ROVER_KWH_PER_EQUIVALENT_M).toBeCloseTo(5.8);
    expect(ROVER_RIG.habitat.towSpeed * 5 * HOUR).toBeCloseTo(10_000);
    const slope = 20 * DEG;
    const low = roverForces('ice', slope, 10, 'habitat', 0, true);
    const high = roverForces('ice', slope, 10, 'habitat', 0, false);
    expect(low.drive).toBe(high.drive);
    expect(low.grade).toBeGreaterThan(low.brakes);
  });

  it('charges a loaded powered rover the same cruise energy as the flat-road model', () => {
    const speed = ROVER_RIG.habitat.towSpeed;
    const start = { x: 0, v: speed, battery: 10_000, hitch: 0, impacts: 0, stress: 0 };
    const input = { throttle: 1, gear: 'auto' as const, brake: false, assistance: true, trailer: true, payloadKg: 500 };
    const next = roverStep(start, input, 'plain', flat, 10, 4.1667, .1);
    const rate = roverRoadEnergy(roverForces('plain', 0, 10, 'habitat', 500), 1);
    expect(next.v).toBeCloseTo(speed);
    expect(start.battery - next.battery).toBeCloseTo((next.x - start.x) * rate);
  });

  it('stops at a steep shelf and rejects unsecured, out-of-range winching', () => {
    expect(idealRoverRise(15 / 3.6, 10)).toBeCloseTo(.868, 3);
    const ledge = { ...flat, height: (x: number) => x < .15 ? 0 : 1.5 };
    const s = { x: 0, v: 4.1, battery: 1_000, hitch: 0, impacts: 0, stress: 0 };
    const u = { throttle: 1, gear: 'high' as const, brake: false, assistance: false, trailer: false };
    const attempt = roverStep(s, u, 'ledge', ledge, 10, 4.17, .1);
    expect(attempt.obstruction).toBe('step');
    expect(attempt.x).toBe(s.x);
    const cable = roverStep({ ...s, v: 0 }, { ...u, throttle: 0, winch: WINCH_REACH_M + 1 }, 'plain', flat, 10, 4.17, .1);
    expect(cable.x).toBe(s.x);
    const ice = { ...flat, features: [{ kind: 'ice' as const, x0: -100, x1: 100, label: '' }] };
    expect(winchAnchor(ice, 1, 0, 1)).toBeNull();
  });

  it('uses graded switchbacks within a finite survey envelope and rejects a cliff', () => {
    const s = useGame.getState();
    const tr = { ...source, features: [{ kind: 'ice' as const, x0: -200, x1: 1000, label: '' }], height: (x: number) => x * .27 };
    const env = { sys, at: HOUR, camp: 0 };
    const detour = plannedSurfaceTrip(s, sys.seed, tr, 0, 500, 120_000, true, env);
    expect(detour.reachable).toBe(true);
    expect(detour.detourMetres).toBeGreaterThan(0);
    const cliff = { ...tr, height: (x: number) => x * 3 };
    const plan = plannedSurfaceTrip(s, sys.seed, cliff, 0, 500, 120_000, true, env);
    expect(plan.reachable).toBe(false);
    expect(plan.blocked).toBe('grade');
  });

  it('includes cargo in the effective hop mass and keys the estimate by atmosphere', () => {
    const empty = allocateHopFuel(1150, 1500, false, HOP_DRY_KG, 2000);
    const loaded = allocateHopFuel(1150, 1500, false, HOP_DRY_KG + 800, 2000);
    expect(empty.budget).toBeCloseTo(1150);
    expect(loaded.budget).toBeLessThan(empty.budget);
    expect(loaded.load.launchKg).toBe(0);
    const p = hopParams(10, true, flightAtmosphere(false));
    const mars = hopParams(10, true, flightAtmosphere(true));
    expect(hopEstimate(p, 5000).cost).not.toBe(hopEstimate(mars, 5000).cost);
    expect(hopThrustScale(2600)).toBeLessThan(1);
  });

  it('uses fuel mass to settle the two reserves exactly once', () => {
    const live = useGame.getState();
    live.newGame(sys.seed, { ...live.settings, survival: false, freeRoam: true });
    const s = useGame.getState();
    const allocation = allocateHopFuel(420, sys.fuelDv, true, HOP_DRY_KG + 800, 1250);
    const use = hopFuelUse(allocation.load, 900);
    expect(use.launchKg).toBeGreaterThan(0);
    clock.t = 10 * HOUR;
    useGame.setState({ phase: 'hop', camp: { ...campDistances(terrainFor(sys), 0), landing: 'clean', x: 0 },
      hop: { fromX: 0, toX: 2000, budget: allocation.budget, cost: 900, fuelLoad: allocation.load },
      surface: { ...s.surface, hopTank: 420 } });
    const outcome = { end: 2000, spent: 900, seconds: 100, manual: true, clean: true };
    finishSurfaceHop(sys, outcome);
    const finished = useGame.getState();
    expect(finished.penaltyDv).toBeCloseTo(reserveDebit(sys.fuelDv, MAIN_DRY_KG, use.launchKg));
    expect(propellantMass(420, HOP_DRY_KG) - propellantMass(finished.surface.hopTank, HOP_DRY_KG)).toBeCloseTo(use.dedicatedKg);
    expect(finished.surface.hopHistory?.[0].propellantKg).toBeCloseTo(use.kg);
    finishSurfaceHop(sys, outcome);
    expect(useGame.getState().penaltyDv).toBe(finished.penaltyDv);
    expect(clock.t).toBe(10 * HOUR + 100);
  });

  it('adds cell electricity and rejected energy back to the declared hydrogen HHV for liquid recovery', () => {
    const cell = fuelCell(H2_SHARE, O2_SHARE, 3, 2);
    expect(cell.water).toBeCloseTo(1);
    expect(cell.energy + cell.heat).toBeCloseTo(CELL_REACTANT_KWH_PER_KG);
    expect(cell.energy).toBeLessThan(CELL_REACTANT_KWH_PER_KG);
  });

  it('finds a later seasonal shadow geometry window without changing the expedition deadline', () => {
    const generated = generateSystem(1, 'navigator', 3);
    const world = { ...generated, site: { ...generated.site, lat: 76 * DEG } };
    const first = nextShadowNoon(world, DAY)!;
    const season = nextShadowGeometryWindow(world, DAY, 250_000)!;
    expect(makeShadowCapture(world, first, 250_000, 100, 'first')).toBeNull();
    expect(season).toBeGreaterThan(first + 60 * DAY);
    expect(season).toBeLessThan(world.lifeSupport);
    expect(makeShadowCapture(world, season, 250_000, 100, 'season')).not.toBeNull();
  });

  it('avoids the correlated cloudy streak that blocked seed 1 for months', () => {
    const clear = Array.from({ length: 200 }, (_, day) => day).filter(day => !isCloudy(1, day * DAY));
    expect(clear.length).toBeGreaterThan(100);
    expect(clear.length).toBeLessThan(190);
  });
});
