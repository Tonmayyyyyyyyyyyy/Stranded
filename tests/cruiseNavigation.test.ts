import { describe, expect, it } from 'vitest';
import { AU, DAY, DEG } from '../src/engine/constants';
import { fitNavigation, fixEllipse, logSighting, type OpticalSighting } from '../src/engine/cruiseNavigation';
import { trainingNavigationModel as model, trainingOpticalSource, trainingWatches } from '../src/engine/cruiseTraining';
import { truthValues } from '../src/engine/chain';
import { launchCoastStart, simulateLaunch } from '../src/engine/launch';
import { bestDirectTransfer, modelFromPrimaries } from '../src/engine/planner';
import { generateSystem } from '../src/engine/system';
import { cruiseModel, cruiseSource, opticalPlate, watchTimes } from '../src/game/cruiseNavigation';
import type { Vec3 } from '../src/engine/vec';

const exposed = trainingWatches.map(({ at, body }) => {
  const plate = opticalPlate(trainingOpticalSource, at, body, 195);
  return {
    at, body, bearing: plate.center + plate.bodyOffset, bearingSigma: plate.bearingSigma,
    disk: { angle: plate.diameter, sigma: plate.diskSigma },
  } satisfies OpticalSighting;
});
const bearings = exposed.map(({ disk, ...bearing }) => bearing);
const at = trainingWatches[2].at;

describe('cruise optical navigation', () => {
  it('illuminates a frozen plate from its actual observer and star without replacing measurement uncertainty by optical blur',()=>{
    // Star at the origin, camera at (2,0): these independent triangles give
    // full, quarter and new phase without calling the renderer's phase helper.
    const plateAt = (position: Vec3) => opticalPlate({
      coast:{at:0,position:[2,0,0],velocity:[0,1,0]},mu:1,
      positionAt:()=>position,radii:{home:.0001,target:.0001},
    },0,'target',195);
    expect(plateAt([-1,0,0]).phase.cosine).toBeCloseTo(1);
    expect(plateAt([1,1,0]).phase.cosine).toBeCloseTo(0);
    expect(plateAt([1,0,0]).phase.cosine).toBeCloseTo(-1);
    const plate=plateAt([1,1,0]);
    expect(plate.resolutionFwhm).not.toBe(plate.bearingSigma);expect(plate.resolutionFwhm).not.toBe(plate.diskSigma);
    expect(plateAt([1,1,0])).toEqual(plate);
  });
  it('preserves line-of-sight uncertainty and gains more from a later, crossed bearing', () => {
    const before = fitNavigation(model, [], at);
    const weak = fitNavigation(model, bearings.slice(0, 2), at);
    const strong = fitNavigation(model, bearings, at);
    expect(fixEllipse(weak).major).toBeGreaterThan(fixEllipse(before).major * 0.35);
    expect(fixEllipse(strong).major).toBeLessThan(fixEllipse(weak).major * 0.30);
    expect(fixEllipse(strong).major).toBeGreaterThan(0);
    expect(strong.arrivalPositionSigma).toBeLessThan(weak.arrivalPositionSigma);
    expect(strong.arrivalSeparation).toBeGreaterThan(before.arrivalSeparation);
    expect(strong.covariance).toHaveLength(4);
    for (const [i, row] of strong.covariance.entries()) {
      expect(row[i]).toBeGreaterThan(0);
      for (const [j, value] of row.entries()) {
        expect(Number.isFinite(value)).toBe(true);
        expect(Math.abs(value - strong.covariance[j][i])).toBeLessThan(Math.max(1, Math.abs(value)) * 1e-9);
      }
    }
  });

  it('uses radius uncertainty in the range fit and replaces the original mark on a revised plate', () => {
    const log = logSighting(bearings, exposed[2]);
    expect(log).toHaveLength(3);
    const withoutDisk = fixEllipse(fitNavigation(model, bearings, at));
    const withDisk = fixEllipse(fitNavigation(model, log, at));
    const uncertainRadius = { ...model, radius: { ...model.radius, target: { value: model.radius.target.value, sigma: .35 * model.radius.target.value } } };
    const uncertain = fixEllipse(fitNavigation(uncertainRadius, log, at));
    expect(withDisk.major).toBeLessThan(withoutDisk.major * 0.7);
    expect(uncertain.major).toBeGreaterThan(withDisk.major * 1.8);
    expect(uncertain.major).toBeLessThanOrEqual(withoutDisk.major * 1.01);
  });

  it('does not use future watches in an earlier fix and wraps bearings at ±180°', () => {
    const first = bearings[0];
    expect(fitNavigation(model, exposed, first.at)).toEqual(fitNavigation(model, exposed.slice(0, 1), first.at));
    const wrapped = fitNavigation(model, [{ ...first, bearing: first.bearing + 360 * DEG }], first.at);
    const ordinary = fitNavigation(model, [first], first.at);
    expect(Math.hypot(wrapped.position[0] - ordinary.position[0], wrapped.position[1] - ordinary.position[1]) / AU).toBeLessThan(1e-10);
  });

  it('keeps the worksheet estimate independent of hidden world and flown state', () => {
    const sys = generateSystem(316, 'navigator', 1);
    const sheet = Object.fromEntries(Object.entries(truthValues(sys)).map(([key, value]) => [key, { value, sigma: 0 }]));
    const plan = bestDirectTransfer(modelFromPrimaries(sheet)!, sys.windows[0])!.plan;
    const coast = launchCoastStart(sys, plan);
    const outcome = { plan, sheet, result: simulateLaunch(sys, plan), navigation: { coast, observations: [] } };
    const altered = {
      ...sys, star: { ...sys.star, mass: sys.star.mass * 1.04 },
      home: { ...sys.home, a: sys.home.a * 0.95 }, target: { ...sys.target, phase0: sys.target.phase0 + 0.5 },
    };
    const actual = { ...coast, velocity: [coast.velocity[0] + 65, coast.velocity[1] - 10, 0] as typeof coast.velocity };
    const baseline = cruiseModel(outcome, sys)!;
    const blind = cruiseModel({ ...outcome, navigation: { ...outcome.navigation, coast: actual } }, altered)!;
    const watch = watchTimes(coast.at, baseline.arrivalAt, plan.tof)[0];
    expect(fitNavigation(baseline, [], watch)).toEqual(fitNavigation(blind, [], watch));
    expect(opticalPlate(cruiseSource(sys, coast), watch, 'target', sys.seed))
      .not.toEqual(opticalPlate(cruiseSource(sys, actual), watch, 'target', sys.seed));
  });

  it('schedules three distinct watches before either the correction or supply limit', () => {
    expect(watchTimes(10 * DAY, 100 * DAY, 0)).toEqual([]);
    for (const elapsed of [10 * DAY, 75 * DAY]) {
      const watches = watchTimes(10 * DAY, 100 * DAY, elapsed);
      expect(new Set(watches).size).toBe(3);
      expect(watches[0]).toBeGreaterThan(10 * DAY);
      expect(watches[2]).toBeLessThan(10 * DAY + Math.min(45 * DAY, elapsed));
    }
  });
});
