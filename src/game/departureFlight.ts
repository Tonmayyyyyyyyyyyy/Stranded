import { recordHandling } from './handlingRecords';
import type { AscentOrbitModel, AscentState } from '../engine/ascent';
import { G } from '../engine/constants';
import { departureCue, departureEscape, departureFromAscent, orbitalClimbAllowance, type DepartureCraft, type DepartureCue } from '../engine/departure';
import { planetPos, planetVel } from '../engine/ephemeris';
import { simulateLaunch, type FlownEscape, type LaunchPlan } from '../engine/launch';
import type { StarSystem } from '../engine/types';
import { add, norm, scale, unit, type Vec3 } from '../engine/vec';
import { clock } from './clock';
import { useGame, type Outcome } from './store';
import { flyTransfer } from './travelSupplies';

export interface DepartureSession {
  craft: DepartureCraft;
  ascentDv: number;
  climbAllowance: number;
  cue: DepartureCue | null;
  firstCue: DepartureCue | null;
  ignitionOffset: number | null;
  echoed: boolean;
}

export interface DepartureReport {
  at: number;
  ascentDv: number;
  climbAllowance: number;
  plannedDv: number | null;
  flownDv: number;
  ignitionOffset: number | null;
  escapeError: number | null;
  plannedCorrection: number | null;
  echoed: boolean;
}

export function plannedEscape(plan: LaunchPlan): Vec3 {
  return [plan.vInfRadial, plan.vInfPrograde, 0];
}

export function estimateDepartureCue(model: AscentOrbitModel, trueRadius: number, craft: DepartureCraft, plan: LaunchPlan) {
  // The altimeter supplies height. The committed radius turns it into a model radius.
  const radius = norm(craft.position) - trueRadius + model.R;
  if (!(radius > model.R)) return null;
  const estimate = { ...craft, position: scale(unit(craft.position), radius) };
  return departureCue(model, estimate, plannedEscape(plan));
}

export function beginDeparture(ascent: AscentState, model: AscentOrbitModel, sys: StarSystem, referenceAscentDv: number) {
  const current = useGame.getState();
  const pending = current.pendingLaunch;
  if (current.phase !== 'ascent' || !pending) return;
  const craft = departureFromAscent(ascent);
  if(pending.plan.flyby&&!departureEscape(G*sys.home.mass,craft)) return;
  const cue = estimateDepartureCue(model, sys.home.radius, craft, pending.plan);
  const climbAllowance = orbitalClimbAllowance({ mu: G * sys.home.mass, R: sys.home.radius }, referenceAscentDv);
  const departure: DepartureSession = { craft, ascentDv: ascent.dv, climbAllowance, cue, firstCue: cue, ignitionOffset: null, echoed: false };
  useGame.setState({ phase: 'departure', pendingLaunch: { ...pending, ascentModel: model, departure }, ascentPenalty: null });
}

export function heliocentricEscape(sys: StarSystem, plan: LaunchPlan, departure: DepartureSession, excess: Vec3): FlownEscape {
  const at = plan.departTime + departure.craft.elapsed;
  const radial = unit(planetPos(sys.home, plan.departTime));
  const prograde = unit(planetVel(sys.home, plan.departTime));
  const rotate = (v: Vec3) => add(scale(radial, v[0]), scale(prograde, v[1]));
  return {
    at,
    position: add(planetPos(sys.home, at), rotate(departure.craft.position)),
    velocity: add(planetVel(sys.home, at), rotate(excess)),
    spent: departure.ascentDv + departure.craft.spent,
  };
}

export function settleDeparture(sys: StarSystem, departure: DepartureSession, action: 'cruise' | 'abort' | 'expired') {
  const s = useGame.getState();
  const plan = s.pendingLaunch?.plan;
  if (s.phase !== 'departure' || !plan) return;
  const excess = action === 'cruise' ? departureEscape(G * sys.home.mass, departure.craft) : null;
  if (action === 'cruise' && !excess) return;
  const at = plan.departTime + departure.craft.elapsed;
  const budget = sys.fuelDv - s.penaltyDv + departure.climbAllowance;
  const spent = departure.ascentDv + departure.craft.spent;
  const nominal = excess ? simulateLaunch({ ...sys, fuelDv: Infinity, lifeSupport: Infinity }, plan) : null;
  const report: DepartureReport = {
    at,
    ascentDv: departure.ascentDv,
    climbAllowance: departure.climbAllowance,
    plannedDv: departure.firstCue?.dv ?? null,
    flownDv: departure.craft.spent,
    ignitionOffset: departure.ignitionOffset,
    escapeError: excess ? Math.hypot(excess[0] - plan.vInfRadial, excess[1] - plan.vInfPrograde) : null,
    plannedCorrection: nominal?.outcome === 'success' ? nominal.correctionCost : null,
    echoed: departure.echoed,
  };
  const outcome: Outcome = excess
    ? flyTransfer(s, sys, budget, plan, heliocentricEscape(sys, plan, departure, excess))
    : { plan, sheet: s.sheet, result: {
      outcome: action === 'expired' ? 'expired' : 'no-escape', departCost: spent, correctionCost: 0,
      captureCost: 0, totalCost: spent, fuelLeft: budget - spent, missUncorrected: 0, arrivalVInf: 0, path: [],
    } };
  if(excess&&report.escapeError!==null) {
    const scale=Math.max(1,Math.hypot(plan.vInfRadial,plan.vInfPrograde)*.03);
    recordHandling('burn',`${s.runId}:departure:${plan.departTime}`,100-15*report.escapeError/scale,departure.echoed,
      `Escape-vector residual ${report.escapeError.toFixed(2)} m/s · departure Δv ${report.flownDv.toFixed(0)} m/s · ignition offset ${report.ignitionOffset===null?'not recorded':report.ignitionOffset.toFixed(1)+' s'}. Compared with your committed plan, not the true interplanetary solution.`,
      'Coast to the planned ignition point, align, then trim the last part of the escape burn.',{at:plan.departTime,ascentDv:report.ascentDv,requested:plannedEscape(plan)});
  }
  clock.t = at;
  clock.stopAt = Infinity;
  clock.pauseAtStop = false;
  clock.paused = true;
  useGame.setState({ phase: excess && outcome.cruise ? 'flight' : 'results', pendingLaunch: null, savedT: at, outcome: { ...outcome, departure: report } });
  clock.emit();
}
