import type { Voice } from './narrativeState';
import type { ObservationSite } from '../engine/flightSites';
import type { IceCore, IceEstimate } from '../engine/iceProspecting';
import type { DescentState } from '../engine/descent';
import type { HopPhase } from '../engine/hop';
import type { RoverTrip } from './surfaceTravel';
import type { GameState } from './store';
import type { Economy } from './economy';

export interface FieldSurvey {
  at: number;
  observers: ObservationSite[];
  cores: IceCore[];
  estimate: IceEstimate;
}
export type TrackerManifest = Pick<GameState, 'trackOn' | 'moonTrackOn' | 'trackGOn' | 'sunCamOn'>;
export interface ManualTow {
  target: number;
  trackers: TrackerManifest;
  from: number;
  hitch?: number;
}

export interface HopSnapshot {
  descent: DescentState;
  start: number | null;
  elapsed: number;
  spent: number;
  reserve: number;
  launched: boolean;
  rescued: boolean;
  echoed: boolean;
  echoActive?: boolean;
  pilot: { phase: HopPhase; n: number };
  trace: { seconds: number; x: number; y: number }[];
  result?: { touch: 'clean' | 'rough' | 'rescued'; site: 'flat' | 'hill' | 'ice' | 'rough'; vertical: number; horizontal: number };
}

export interface HopRecord {
  context?: string;
  from: number;
  to: number;
  end: number;
  at: number;
  spent: number;
  propellantKg?: number;
  launchDebit?: number;
  elapsed: number;
  precision?: number;
  manual: boolean;
  trace: HopSnapshot['trace'];
}

export interface SurfaceState {
  economy?: Economy;
  roverX: number | null;
  roverBattery: number;
  busyUntil: number;
  task: null | { operator?: Voice; kind: 'drive' | 'tow' | 'haul' | 'process' | 'mine'; toX?: number; start?: number; done: number;
    trip?: RoverTrip; deposit?: string; raw?: number; repeat?: number; trackers?: TrackerManifest; assembly?: 'habitat' | 'cradle' };
  found: string[];
  collected: string[];
  hopTank: number;
  iceLoads: number;
  fuelMade: number;
  lastRefill: number;
  shipX?: number;
  assembly?: 'habitat' | 'cradle';
  deposits?: Record<string, number>;
  surveyed?: Record<string, FieldSurvey>;
  scanned?: string[];
  iceQueue?: { source: string; water: number }[];
  visited?: string[];
  fieldLog?: { at: number; title: string; detail: string }[];
  events?: string[];
  roverImpacts?: number;
  manualDriving?: boolean;
  tow?: ManualTow;
  tows?: number;
  hopHistory?: HopRecord[];
  /** Sights from the portable observing rig do not move the camp instruments. */
  outpost?: { id: string; x: number; at: number; sights: number; active?: boolean };
}

export function tracksToPack(s: TrackerManifest): TrackerManifest {
  return { trackOn: s.trackOn, moonTrackOn: s.moonTrackOn, trackGOn: s.trackGOn, sunCamOn: s.sunCamOn };
}
export const packedTrackers: TrackerManifest = { trackOn: false, moonTrackOn: false, trackGOn: false, sunCamOn: false };

export function fieldNote(surface: SurfaceState, at: number, title: string, detail: string): SurfaceState {
  return { ...surface, fieldLog: [{ at, title, detail }, ...(surface.fieldLog ?? [])].slice(0, 40) };
}
