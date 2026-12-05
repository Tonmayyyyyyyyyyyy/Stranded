import { variantOf } from '../engine/chapters';
import { G } from '../engine/constants';
import { fitNavigation, heading, rotatePlanar } from '../engine/cruiseNavigation';
import { flyFlyby } from '../engine/flyby';
import type { CruiseBurn } from '../engine/launch';
import { lambert, propagate } from '../engine/orbits';
import { giantState, modelFromPrimaries, posAt, targetState, velAt } from '../engine/planner';
import type { StarSystem } from '../engine/types';
import { add, scale, sub, unit, type Vec3 } from '../engine/vec';
import { cruiseModel } from './cruiseNavigation';
import type { Outcome } from './store';

const sample = (length: number, at: (fraction: number) => Vec3) => Array.from({ length }, (_, i) => at(i / (length - 1)));
export interface TransferMapData {
  orbits: { path: Vec3[]; color: string; at: (time: number) => Vec3 }[];
  planned: Vec3[];
  revised: Vec3[];
  fix?: Vec3;
  shipAt?: (at: number) => Vec3;
  /** Worksheet encounter velocities in the giant's rest frame, not a flown local track. */
  encounter?: { at: number; incoming: Vec3; outgoing: Vec3 };
}

export function transferMap(outcome: Outcome, sys: StarSystem, preview?: CruiseBurn): TransferMapData {
  const player = modelFromPrimaries(outcome.sheet, variantOf(sys.features));
  if (!player) return { orbits: [], planned: [], revised: [] };
  const { plan, navigation } = outcome;
  const epoch = navigation?.coast.at ?? plan.departTime;
  const angle = heading(posAt(player.a1, player.P1, player, epoch));
  const frame = (p: Vec3) => rotatePlanar(p, -angle);
  const orbit = (period: number, color: string, position: (time: number) => Vec3) => ({
    path: sample(97, f => frame(position(epoch + period * f))), color, at: (t: number) => frame(position(t)),
  });
  const orbits = [
    orbit(player.P1, '#ffb26b', t => posAt(player.a1, player.P1, player, t)),
    orbit(player.P2, '#79c4ff', t => targetState(player, t)[0]),
    ...(player.giant ? [orbit(player.giant.P, '#ffe6b8', t => giantState(player, t)[0])] : []),
  ];
  const r = posAt(player.a1, player.P1, player, epoch);
  const v = velAt(player.a1, player.P1, player, epoch);
  const escape = add(v, add(scale(unit(r), plan.vInfRadial), scale(unit(v), plan.vInfPrograde)));
  const mu = G * player.Mstar;
  const span = plan.departTime + plan.tof - epoch;
  const arc = (r0: Vec3, v0: Vec3, seconds: number) => sample(49, f => frame(propagate(r0, v0, f * seconds, mu)[0]));
  if (plan.flyby && player.giant) {
    const { tof1, muModel } = plan.flyby;
    const [rg, vg] = giantState(player, epoch + tof1);
    const firstLeg = lambert(r, rg, tof1, mu);
    if (!firstLeg) return { orbits, planned: [], revised: [] };
    const first = arc(r, firstLeg[0], tof1);
    // Both legs meet at the dated patched-conic encounter.
    const incoming = sub(firstLeg[1], vg);
    const outgoing = flyFlyby(incoming, muModel, plan.flyby);
    if(!outgoing) return {orbits,planned:first,revised:[],fix:frame(rg)};
    const exit = add(vg, outgoing);
    const last = arc(rg, exit, span - tof1);
    first[first.length - 1] = frame(rg);
    return { orbits, planned: [...first, ...last.slice(1)], revised: [], fix: frame(rg), encounter: { at: epoch + tof1, incoming, outgoing },
      shipAt: t => frame(t < epoch + tof1 ? propagate(r, firstLeg[0], t - epoch, mu)[0] : propagate(rg, exit, t - epoch - tof1, mu)[0]) };
  }
  const planned = arc(r, escape, span);
  const model = navigation && cruiseModel(outcome, sys);
  const at = (epoch + plan.departTime + plan.tof) / 2;
  if (!model || (!navigation?.observations.length && !navigation?.burn && !preview)) return { orbits, planned, revised: [], shipAt: t => frame(propagate(r, escape, t - epoch, mu)[0]) };
  const fix = fitNavigation(model, navigation?.observations ?? [], at);
  const delivered = preview?.vector ?? navigation?.burn?.delivered.vector ?? [0, 0, 0];
  return { orbits, planned, shipAt: t => propagate(fix.position, t < at ? fix.velocity : add(fix.velocity, delivered), t - at, mu)[0], fix: navigation?.observations.length || preview ? fix.position : undefined, revised: [
    ...sample(49, f => propagate(fix.position, fix.velocity, (epoch - at) * (1 - f), mu)[0]),
    ...sample(49, f => propagate(fix.position, add(fix.velocity, delivered), (model.arrivalAt - at) * f, mu)[0]).slice(1),
  ] };
}
