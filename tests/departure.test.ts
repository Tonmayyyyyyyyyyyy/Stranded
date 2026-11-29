import { beforeAll, describe, expect, it } from 'vitest';
import { ascentParameters, ascentStart, autopilot, inOrbit, stepAscent, type AscentParams, type AscentState } from '../src/engine/ascent';
import { DEG, G } from '../src/engine/constants';
import { DEPARTURE_THRUST, departureCue, departureEscape, departureFromAscent, orbitalClimbAllowance, parkingOrbit, stepDeparture, type DepartureCue } from '../src/engine/departure';
import { planetPos } from '../src/engine/ephemeris';
import { simulateLaunch, type LaunchPlan } from '../src/engine/launch';
import { bestDirectTransfer } from '../src/engine/planner';
import { botPlay, PERFECT } from '../src/engine/solver';
import { generateSystem } from '../src/engine/system';
import { norm, sub } from '../src/engine/vec';
import { heliocentricEscape, plannedEscape } from '../src/game/departureFlight';

const system = generateSystem(316, 'legend');
let model: AscentParams;
let ascent: AscentState;
let plan: LaunchPlan;
let cue: DepartureCue;

beforeAll(() => {
  const bot = botPlay(system, PERFECT, 7);
  plan = bestDirectTransfer(bot.model!, bot.departTime!)!.plan;
  model = ascentParameters({ mu: G * system.home.mass, R: system.home.radius }, false);
  ascent = ascentStart(model);
  for (let i = 0; i < 120000 && !inOrbit(model, ascent); i++) ascent = stepAscent(model, ascent, autopilot(model, ascent), .05);
  cue = departureCue(model, departureFromAscent(ascent), plannedEscape(plan))!;
});

function flyBurn(delay = 0, aim = 0, fraction = 1) {
  const start = departureFromAscent(ascent);
  let ship = stepDeparture(model.mu, start, cue.at - start.elapsed + delay, cue.heading + aim, 0);
  const impulse = cue.dv * fraction;
  const duration = impulse / DEPARTURE_THRUST;
  const steps = Math.ceil(duration);
  for (let i = 0; i < steps; i++) ship = stepDeparture(model.mu, ship, duration / steps, cue.heading + aim, impulse / steps);
  return ship;
}

function transfer(ship: ReturnType<typeof departureFromAscent>) {
  const excess = departureEscape(model.mu, ship)!;
  const climbAllowance = orbitalClimbAllowance(model, ascent.dv);
  const escape = heliocentricEscape(system, plan, {
    craft: ship, ascentDv: ascent.dv, climbAllowance, cue, firstCue: cue, ignitionOffset: 0, echoed: false,
  }, excess);
  const result = simulateLaunch({ ...system, fuelDv: system.fuelDv + climbAllowance }, plan, Infinity, escape);
  return { excess, escape, result, budget: system.fuelDv + climbAllowance };
}

describe('flown orbital departure', () => {
  it('uses the finite burn to reach the Lambert escape and charges ascent and burn once', () => {
    const ship = flyBurn();
    const { excess, escape, result, budget } = transfer(ship);
    expect(norm(sub(excess, plannedEscape(plan)))).toBeLessThan(1);
    expect(result.outcome).toBe('success');
    expect(result.departCost).toBeCloseTo(ascent.dv + cue.dv);
    expect(result.fuelLeft).toBeCloseTo(budget - result.totalCost);
    expect(result.path[0]).toEqual(escape.position);
    expect(escape.at).toBeCloseTo(plan.departTime + ship.elapsed);
    expect(norm(sub(result.path.at(-1)!, planetPos(system.target, plan.departTime + plan.tof)))).toBeLessThan(100);
  });

  it('passes timing and aim errors through the coast and correction calculation', () => {
    const reference = transfer(flyBurn());
    const late = transfer(flyBurn(75));
    const angled = transfer(flyBurn(0, -3 * DEG));
    for (const miss of [late, angled]) {
      expect(norm(sub(miss.excess, reference.excess))).toBeGreaterThan(30);
      expect(norm(sub(miss.result.path[20], reference.result.path[20]))).toBeGreaterThan(1000);
      expect(Math.abs(miss.result.correctionCost - reference.result.correctionCost)).toBeGreaterThan(10);
    }
  });

  it('preserves fuel spent on a short burn and provides a new cue from the changed orbit', () => {
    const ship = flyBurn(0, 0, .2);
    expect(departureEscape(model.mu, ship)).toBeNull();
    expect(parkingOrbit(model, ship)).toBe(true);
    expect(ship.spent).toBeCloseTo(cue.dv * .2);
    const retry = departureCue(model, ship, plannedEscape(plan))!;
    expect(retry.spentBefore).toBe(ship.spent);
    expect(retry.at).toBeGreaterThanOrEqual(ship.elapsed);
  });
});
