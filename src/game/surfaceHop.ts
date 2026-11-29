import { hopContext, recordHandling } from './handlingRecords';
import { hopFuelUse, reserveDebit } from '../engine/hopFuel';
import { HOP_DRY_KG, MAIN_DRY_KG } from '../engine/resourceFlows';
import { clampSurface } from '../engine/surfaceRegion';
import type { StarSystem } from '../engine/types';
import { clock } from './clock';
import { fieldNote, type HopRecord } from './surfaceMissions';
import { markSurfaceVisit, relocateCamp } from './surface';
import { advanceHopTime } from './sim';
import { useGame } from './store';

export interface HopCompletion {
  end: number;
  spent: number;
  seconds: number;
  manual: boolean;
  clean: boolean;
  trace?: HopRecord['trace'];
}

export function hopFuelSpent(budget: number, left: number, reserve: number) {
  // Rescue may add an emergency allocation. Saved launch/camp tanks only
  // cover the portion of the committed flight budget actually consumed.
  return Math.max(0, Math.min(budget, budget + reserve - left));
}

export function finishSurfaceHop(sys: StarSystem, flown: HopCompletion) {
  const current = useGame.getState();
  if (current.phase !== 'hop' || !current.hop) return;
  const hop = current.hop;
  const budget = Math.max(0, hop.budget ?? hop.cost);
  const fuel = Math.max(0, Math.min(flown.spent, budget));
  const stock = Math.max(0, current.surface.hopTank);
  let dedicatedSpent: number;
  let launchSpent: number;
  const use = hop.fuelLoad && hopFuelUse(hop.fuelLoad, fuel);
  if (use) {
    dedicatedSpent = reserveDebit(stock, HOP_DRY_KG, use.dedicatedKg);
    launchSpent = reserveDebit(Math.max(0, sys.fuelDv - current.penaltyDv), MAIN_DRY_KG, use.launchKg);
  } else {
    const dedicated = hop.launchFuel === undefined ? stock : Math.max(0, budget - hop.launchFuel);
    dedicatedSpent = Math.min(dedicated, fuel, stock);
    launchSpent = Math.min(hop.launchFuel ?? fuel, Math.max(0, fuel - dedicatedSpent));
  }
  const completion = hop.settlement ?? { ...flown, start: clock.t,
    charged: use ? fuel : dedicatedSpent + launchSpent, propellantKg: use?.kg, launchDebit: use ? launchSpent : undefined };
  if (!hop.settlement) {
    // The fuel payment and the clock anchor are one persisted transaction.
    useGame.setState({ hop: { ...hop, settlement: completion },
      penaltyDv: current.penaltyDv + launchSpent,
      surface: { ...current.surface, hopTank: stock - dedicatedSpent } });
  }
  const seconds = Math.max(0, completion.start + completion.seconds - clock.t);
  if (seconds > 0 && !advanceHopTime(seconds)) return;
  const s = useGame.getState();
  if (s.phase !== 'hop') return;
  const from = hop.fromX ?? s.camp?.x ?? 0;
  const x = clampSurface(completion.end);
  const padMiss = Math.abs(x - hop.toX);
  const precision = completion.manual && completion.clean && padMiss <= 125 ? padMiss : undefined;
  const record: HopRecord = {
    from, to: hop.toX, end: x, at: clock.t, spent: completion.charged, propellantKg: completion.propellantKg, launchDebit: completion.launchDebit, elapsed: completion.seconds,
    context: hopContext(s,completion.start),
    manual: completion.manual, precision, trace: completion.trace ?? [],
  };
  recordHandling('hop',`${s.runId}:hop:${completion.start}`,Math.max(0,100-padMiss/8-Math.max(0,completion.charged-(hop.cost??0))/20),!completion.manual,
    `${padMiss.toFixed(1)} m from selected pad · ${completion.charged.toFixed(0)} m/s flown · ${completion.seconds.toFixed(0)} s.`,
    'Leave a braking margin and use small lateral corrections near the pad.',record.context);
  const field = markSurfaceVisit({ ...s.surface, shipX: x,
    roverX: hop.carriedRover ? null : s.surface.roverX ?? from,
    outpost: s.surface.outpost && { ...s.surface.outpost, active: false }, hopHistory: [...s.surface.hopHistory ?? [], record].slice(-24),
  }, x, clock.t);
  const site = relocateCamp(s, sys, x);
  useGame.setState({ ...hop.trackers, surface: fieldNote(field, clock.t, precision === undefined ? 'Surface hop completed' : 'Precision hop medal',
    `${(record.spent).toFixed(0)} m/s flown${record.propellantKg === undefined ? '' : ` · ${record.propellantKg.toFixed(1)} kg propellant`} · ${Math.round(record.elapsed)} simulated seconds`),
    camp: site, hop: null, phase: 'play', screen: 'map' });
}
