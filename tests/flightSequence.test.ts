import { describe, expect, it } from 'vitest';
import { ascentAir, ascentParameters, ascentStart, stepAscent } from '../src/engine/ascent';
import { flightAtmosphere } from '../src/engine/atmosphere';
import { truthValues } from '../src/engine/chain';
import { DAY, DEG, G } from '../src/engine/constants';
import { commandedBurn, correctionStart, stepCorrection } from '../src/engine/cruiseCorrection';
import { chuteAvailable, deployChute } from '../src/engine/descent';
import { planetPos, planetVel } from '../src/engine/ephemeris';
import { arrivalRoutes, descentHandoff, entryEnergy, entryLoads, stepEntry } from '../src/engine/entry';
import { celestialPoleAltitude, destinationSite, moveAlongMeridian, skyAtDestination } from '../src/engine/flightSites';
import { launchCoastStart, simulateLaunch } from '../src/engine/launch';
import { lambert, propagate } from '../src/engine/orbits';
import { bestDirectTransfer, modelFromPrimaries } from '../src/engine/planner';
import { generateSystem } from '../src/engine/system';
import { add, norm, sub } from '../src/engine/vec';
import { launchForecast, launchWind } from '../src/game/launchWeather';
import { descentParameters, landingPrecision } from '../src/game/arrivalSites';

const sys = generateSystem(316, 'navigator', 1);
const model = modelFromPrimaries(Object.fromEntries(Object.entries(truthValues(sys)).map(([key, value]) => [key, { value, sigma: 0 }])))!;

describe('cruise-to-entry flight sequence', () => {
  it('charges all thrust while accumulating the vector of the flown burn', () => {
    const first = stepCorrection(correctionStart(0), 1, 0, 1, 8);
    const second = stepCorrection(first, 1, Math.PI, 1, 8);
    expect(second.spent).toBe(8);
    expect(norm(second.vector)).toBeCloseTo(2);
    const settled = stepCorrection(second, 1, 0, 1, 8);
    expect(settled.vector).toEqual(second.vector);
    expect(settled.spent).toBe(8);
  });

  it('moves the actual encounter when the pilot misses the planned burn heading', () => {
    const plan = bestDirectTransfer(model, sys.windows[0])!.plan;
    const coast = launchCoastStart(sys, plan);
    const nominal = simulateLaunch(sys, plan);
    const escape = { ...coast, velocity: add(coast.velocity, [550, 10, 0]), spent: nominal.departCost };
    const mu = G * sys.star.mass;
    const half = plan.tof / 2;
    const [p, v] = propagate(escape.position, escape.velocity, half, mu);
    const rendezvous = lambert(p, planetPos(sys.target, plan.departTime + plan.tof), half, mu)!;
    const correction = sub(rendezvous[0], v);
    const good = simulateLaunch({ ...sys, fuelDv: 20000 }, plan, Infinity, escape, { vector: correction, spent: norm(correction) });
    const wrong = simulateLaunch({ ...sys, fuelDv: 20000 }, plan, Infinity, escape, commandedBurn(Math.atan2(correction[1], correction[0]) + 35 * DEG, norm(correction)));
    expect(good.outcome).toBe('success');
    expect(norm(good.encounter!.position)).toBeCloseTo(good.encounter!.influence, 2);
    expect(good.encounter!.velocity.every(Number.isFinite)).toBe(true);
    expect(norm(sub(rendezvous[1], planetVel(sys.target, plan.departTime + plan.tof)))).toBeGreaterThan(0);
    expect(wrong.correctionCost).toBeCloseTo(good.correctionCost, 8);
    expect(wrong.correctedMiss!).toBeGreaterThan(good.correctedMiss! + 1e7);
    expect(wrong.outcome).toBe('lost');
  });

  it('forecasts physically distinct powered, direct, and bound aerobraking routes', () => {
    const earth = { ...flightAtmosphere(true, true), radius: 6.371e6, mu: 3.986e14 };
    const routes = arrivalRoutes(earth, 2800, earth.radius + 300000, 0, 900);
    const power = routes.find(route => route.kind === 'capture')!;
    const direct = routes.find(route => route.kind === 'direct')!;
    const aero = routes.find(route => route.kind === 'aerobrake')!;
    expect(entryEnergy(earth, power.start)).toBeLessThan(0);
    expect(entryEnergy(earth, direct.start)).toBeGreaterThan(0);
    expect(entryLoads(earth, direct.start).speed).toBeGreaterThan(entryLoads(earth, power.start).speed);
    expect(aero.aero!.apoAfter).toBeLessThan(aero.aero!.apoBefore);
    expect(aero.setupSeconds).toBeGreaterThan(power.setupSeconds);
    const loaded = stepEntry(earth, { ...direct.start, altitude: 60000 }, 0, .1);
    expect(loaded.heat).toBeGreaterThan(0);
    expect(loaded.peakPressure).toBeGreaterThan(0);
    expect(power.forecast.condition).toBe('descent');
    expect(descentHandoff(power.forecast.state)).toEqual({ y: power.forecast.state.altitude,
      vx: power.forecast.state.tangential, vy: power.forecast.state.radial });
  });

  it('disallows a parachute that is too fast even above most of the atmosphere', () => {
    const p = descentParameters(sys, false);
    const sample = { x: 0, y: 45e3, vx: 465, vy: 0, th: 0, om: 0, fuel: 200, chute: 'stowed' as const, t: 0 };
    expect(chuteAvailable(p, sample)).toBe(false);
    expect(deployChute(p, sample).chute).toBe('torn');
    expect(deployChute(p, { ...sample, vx: 100 }).chute).toBe('open');
  });

  it('uses the measured wind in both dynamic pressure and drag', () => {
    const p = { ...ascentParameters({ R: 6.371e6, mu: 3.986e14 }, false), rho0: 1 };
    const start = { ...ascentStart(p), vt: 200 };
    expect(ascentAir(p, start).pressure).toBe(20000);
    expect(ascentAir({ ...p, wind: -50 }, start).pressure).toBe(31250);
    expect(stepAscent({ ...p, wind: -50 }, start, { pitchRate: 0, throttle: 0 }, .05).vt)
      .toBeLessThan(stepAscent(p, start, { pitchRate: 0, throttle: 0 }, .05).vt);
    const weather = launchForecast(316, DAY, true);
    expect(weather.next).toBeGreaterThan(DAY);
    expect(Math.abs(launchWind(316, weather.next, true) - weather.estimate)).toBeLessThanOrEqual(weather.uncertainty);
  });

  it('changes the actual sky with latitude and recomputes the destination from the touchdown site', () => {
    const north = moveAlongMeridian({ lat: 10 * DEG, lon: 0 }, sys.home.radius * 45 * DEG, sys.home.radius);
    expect(celestialPoleAltitude(sys, DAY, north) / DEG).toBeCloseTo(55, 10);
    const site = destinationSite(sys, DAY, [0, -3e7, 0], 350, 'beacon');
    const here = skyAtDestination(sys, DAY, site);
    const opposite = skyAtDestination(sys, DAY, { ...site, lon: site.lon + Math.PI });
    expect(here.home.alt).not.toBeCloseTo(opposite.home.alt);
    expect(site).toMatchObject({ planet: 'target', id: 'beacon', system: sys.seed });
    expect(landingPrecision({ kind: 'flat', id: 'beacon', label: 'Beacon', coordinate: site, daylight: true, x: 200 }, 250, true)).toBe(50);
  });
});
