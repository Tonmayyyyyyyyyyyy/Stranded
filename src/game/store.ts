import type { WorkshopOperation } from './workshopOperations';
import { reliableStorage, mergeSaveDefaults } from './saveStorage';
import { unfinishedCard } from './expeditionRecords';
import { freshAccessibility, normalizeAccessibility, type Accessibility } from './accessibility';
import { freshAdventures, type AdventureProfile } from './adventures';
import { freshAppearance, freshMemories, type Appearance, type ExpeditionMemories } from './expeditionRecord';
import { freshNarrative, nextNarrative, crewVoice, type Voice, type Narrative, type NarrativeArchive } from './narrativeState';
import type { HopFuelLoad } from '../engine/hopFuel';
import type { HopCompletion } from './surfaceHop';
import type { HopSnapshot, SurfaceState, TrackerManifest } from './surfaceMissions';
import type { RoverTrip } from './surfaceTravel';
import { siteLocation, type ObservationSite } from '../engine/flightSites';
import type { DestinationPad } from './arrivalSites';
import type { EntryRoute } from '../engine/entry';
import { createPacingRecord, type PacingRecord } from './pacing';
import type { AuroraPhoto } from './auroraWatch';
import type { MeteorPhoto } from './meteorWatch';
import type { OccultationRecord } from './occultationWatch';
import type { MicrometerObservation } from './micrometer';
import { freshSchoolRewards, type SchoolRewards } from './schoolRewards';
import type { ParallaxPair, ParallaxReading, ParallaxInvestigationRecord } from './parallaxObservation';
import type { RadiusFieldNote, RadiusDiscoveries } from './radiusCrossCheck';
import type { ShadowReading } from './shadowObservation';
import type { MoonStudy } from './moonObservations';
import type { RetroStudy } from './observedMotion';
// Persistent game state (zustand + localStorage). Time itself lives in clock.ts.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AscentOrbitModel } from '../engine/ascent';
import type { DepartureReport, DepartureSession } from './departureFlight';
import type { CruiseNavigation } from './cruiseNavigation';
import type { Estimate, PrimaryKey } from '../engine/chain';
import type { LaunchPlan, LaunchResult } from '../engine/launch';
import type { Difficulty } from '../engine/types';
import { clock } from './clock';
import { modeOf } from './modes';
import type { Prediction } from './predictions';
import type { ChallengeId } from './challenges';
import type { ProbeState } from './probeState';
import type { AtlasCard, SystemNames } from './atlas';
import type { FlightLeg, PilotingRecord } from './piloting';
import { RULESET_VERSION, world } from './world';
import type { ExerciseId, TrainingHistory } from './training';
import type { ArchiveProgress } from './transitArchive';
import type { ReadingPredictions } from './readingPredictions';
import type { MeasurementEnvironment } from './measurementEnvironment';
import { earnedSharpEyeAwards, type SharpEyeAwards, type SharpEyeCondition } from './sharpEye';
import { acknowledgeObservation } from './measurementFeedback';
import type { VerificationRecord } from './verification';
import { earnsTwentySwings, type PendulumTechnique } from './pendulumTechnique';
import type { FlareSession } from './flareObservation';
import type { PhaseSighting } from './phaseObservation';
import type { RelayTag } from './relayObservation';
import type { SkySighting } from './skyObservation';
import type { ConstellationSketch } from './constellationSketch';
import type { RoverOuting } from './roverOuting';

export type Screen =
  | 'map'
  | 'drive'
  | 'probe'
  | 'gnomon'
  | 'hub'
  | 'pendulum'
  | 'hill'
  | 'observatory'
  | 'rover'
  | 'sheet'
  | 'launch'
  | 'resources'
  | 'workshop'
  | 'codex'
  | 'crew';
export type Phase = 'title' | 'prologue' | 'intro' | 'play' | 'ascent' | 'departure' | 'flight' | 'landing' | 'hop' | 'fold' | 'results';

export interface Reading {
  id: string;
  key: PrimaryKey;
  value: number;
  at: number;
  kept: boolean;
  note: string;
  observer?: ObservationSite;
  /** Observed quantities retained for optional prediction training. */
  pendulum?: { length: number; period: number; swings?: number; time?: number; technique?: PendulumTechnique };
  parallax?: ParallaxReading;
  micrometer?: MicrometerObservation;
  environment?: MeasurementEnvironment;
}

export interface TimedValue {
  source?: 'manual' | 'echo' | 'tracker';
  observer?: ObservationSite;
  skyLatitude?: number;
  at: number;
  v: number;
  environment?: MeasurementEnvironment;
}

export interface Settings {
  difficulty: Difficulty;
  /** Forecast and guessing exercises. Off by default in Cadet; offered once as a pop-up. */
  forecasts?: boolean;
  forecastOffer?: 'done';
  survival: boolean;
  formulas: boolean;
  sound: boolean;
  /** Independent audio mix, optional for compatibility with existing saves. */
  musicVolume?: number;
  effectsVolume?: number;
  /** Free Roam: no deadline, no score, an optional true-value overlay. */
  freeRoam?: boolean;
  /** Absent in legacy saves, which used expedition wins as campaign progress. */
  campaignRun?: boolean;
  pacingStudy?: boolean;
  freeRoamGuidance?: boolean;
  /** Optional Cadet objectives and unsolicited coaching; warnings remain available. */
  cadetGuidance?: boolean;
  rulesetVersion?: number;
  flightSensitivity?: number;
  flightReducedMotion?: boolean;
  skyReducedFlicker?: boolean;
  skyTrackTrail?: boolean;
  flightPractice?: FlightLeg;
  /** Free Roam sandbox overlay: show the true values on the sheet. */
  showTruth?: boolean;
  /** Astronomer Challenges chosen for this run. */
  challenges?: ChallengeId[];
}

export interface SurvivalState {
  o2: number; // days of oxygen
  food: number; // days of food
  power: number; // battery %, 0..100
  parts: number;
  salvageLeft: number;
  upgrades: string[];
  greenhouseSince: number | null;
  leak: boolean;
  /** Day the current leak started, for the alert. */
  leakSince?: number;
  lastDay: number;
  /** Cabin supplies paid for hops during the current expedition day. */
  hopUpkeep?: { air: number; food: number };
  log: string[];
}

export interface EchoLine {
  speaker?: Voice;
  id: string;
  text: string;
  /** Coaching (next steps, discoveries pointed out); silent in modes where ECHO doesn't coach. */
  coach?: boolean;
  mood?: 'calm' | 'alert' | 'happy';
}

export interface CampInfo {
  site: 'flat' | 'hill' | 'ice' | 'rough';
  landing: 'clean' | 'rough' | 'rescued' | 'skipped';
  coordinate?: ObservationSite;
  /** Position along the landing strip (m) and distances to features (km). */
  x: number;
  hillKm: number;
  iceKm: number;
}

export interface Outcome {
  plan: LaunchPlan;
  result: LaunchResult;
  departure?: DepartureReport;
  approach?: { route: EntryRoute; pad?: DestinationPad; peakFlux?: number; peakPressure?: number; heat?: number };
  navigation?: CruiseNavigation;
  cruise?: { elapsed: number; departedAt?: number; departureMargin: number; airLeft?: number; foodLeft?: number; budget?: number; limit?: number };
  sheet: Partial<Record<PrimaryKey, Estimate>>;
}

export interface TutorialState {
  active: boolean;
  step: number;
  /** Things the player has done that tutorial steps wait for (e.g. 'pend-released'). */
  flags: string[];
  /** Lessons the player has opened (for the lesson library). */
  lessons: string[];
  /** Extra text ECHO shows on the current step (e.g. the pre-flight report). */
  note?: string[];
}

export type EclipseImage = 'steady' | 'dim' | 'shadow' | 'dark';
export interface EclipseSighting { at: number; image: EclipseImage; note: string; observer?: ObservationSite }

export interface GameState {
  accessibility: Accessibility;
  /** Methods actually used during this expedition; never cleared by changing a toggle. */
  accessUsed: string[];
  journeyDiscovery: boolean;
  /** First journey: the player has been shown what the Sheet's constellation is for. */
  journeySheetSeen: boolean;
  /** Discovery moments already celebrated in this expedition. */
  momentsSeen: string[];
  crewWelcome: { offered: boolean; cursor: number; completed: boolean };
  firstDiscovery: boolean;
  workshopOperation: WorkshopOperation | null;
  runtimeSnapshots: Record<string, unknown>;
  resumePhase?: Phase;
  phase: Phase;
  screen: Screen;
  settings: Settings;
  seed: number;
  /** UTC date captured when starting a Daily setup; ordinary runs leave it unset. */
  dailyDate?: string;
  savedT: number;
  pacingRecord: PacingRecord | null;
  readings: Reading[];
  sheet: Partial<Record<PrimaryKey, Estimate>>;
  starObs: TimedValue[]; // star longitude against background stars (rad)
  /** Year log on autopilot: ECHO logs the star at each clear dawn or dusk. */
  yearAuto?: boolean;
  skySightings: SkySighting[];
  relayTag: RelayTag | null;
  meteorPhotos: MeteorPhoto[];
  auroraPhotos: AuroraPhoto[];
  constellationSketches: ConstellationSketch[];
  pendulumMilestones: string[];
  sharpEyeAwards?: SharpEyeAwards;
  sharpEyeNotified?: SharpEyeCondition[];
  trackOn: boolean;
  track: TimedValue[]; // blue planet longitude (rad), nightly
  moonTrackOn: boolean;
  occultations: OccultationRecord[];
  eclipseSightings: EclipseSighting[];
  phaseSightings: PhaseSighting[];
  flareSessions: FlareSession[];
  moonTrack: TimedValue[]; // moon offset from planet (rad)
  /** Chapter 7: the giant's nightly longitude, its moon's offset, and its marked oppositions. */
  trackGOn: boolean;
  trackG: TimedValue[];
  moonTrackG: TimedValue[];
  oppPicksG: number[];
  /** Chapter 8: logged offsets of the three nearby stars, and the confirmed navigation fix. */
  starPar: { i: number; at: number; v: number; source?: 'tracker'; environment?: MeasurementEnvironment; observer?: ObservationSite }[];
  navFix: string | null;
  foldJump: { location: string; at: number } | null;
  identified: boolean;
  oppPicks: number[]; // times the player marked as oppositions
  /** Turning points of the backward loop the player marked; each pair gives an opposition at its middle. */
  turnPicks?: number[];
  rover: { dist: number; target: number; departAt: number; arriveAt: number; trip?: RoverTrip };
  missionsDone: string[];
  cadetHelp: { warnings: Record<string, number>; offered: string[] };
  hintsUsed: number;
  /** How many hint levels each sheet quantity has opened (kept, so a hint is paid once). */
  hintsSeen: Partial<Record<string, number>>;
  /** Extra life support (s), e.g. when leaving Flight School late with the air already spent. */
  lifeExtra: number;
  checksUsed: number;
  verificationHistory: VerificationRecord[];
  penaltyDv: number; // spent flight reserve, including paid checks and expedition costs
  codex: string[];
  achievements: string[];
  echo: EchoLine[];
  seenEcho: string[];
  survival: SurvivalState;
  outcome: Outcome | null;
  lastNightLog: number;
  tutorial: TutorialState;
  training: TrainingHistory;
  transitArchive: ArchiveProgress | null;
  schoolRewards: SchoolRewards;
  radiusFieldNote: RadiusFieldNote | null;
  radiusDiscoveries: RadiusDiscoveries | null;
  moonStudies: MoonStudy[];
  retroStudy: RetroStudy | null;
  parallaxPair: ParallaxPair | null;
  roverOuting: RoverOuting | null;
  parallaxInvestigations: ParallaxInvestigationRecord[];
  readingPredictions: ReadingPredictions;
  instrumentSetup: { pendulumScreen: boolean };
  schoolOpen: { chapter?: number; crash?: boolean } | null;
  schoolSession: { id: ExerciseId; start: number; end: number; completedSteps: string[]; assisted: boolean; initialObservations?: number } | null;
  /** Identifies this run, so checkpoints from an older run are ignored. */
  runId: number;
  /** Campaign chapter of this run (1 = the first system, also used for plain expeditions). */
  chapter: number;
  /** Best result per chapter and mode, kept across runs. */
  campaign: Record<number, { done: boolean; best: Partial<Record<Difficulty, { grade: string; score: number; context?: string }>> }>;
  /** Surface exploration: rover position and charge, finds collected, hop tank, ice. */
  surface: SurfaceState;
  /** A hop of the ship in progress (the landing is flown). */
  hop: { toX: number; cost: number; fromX?: number; budget?: number; launchFuel?: number; fuelLoad?: HopFuelLoad; carriedRover?: boolean; trackers?: TrackerManifest;
    snapshot?: HopSnapshot; settlement?: HopCompletion & { start: number; charged: number; propellantKg?: number; launchDebit?: number }; regionalStarted?: boolean; regional?: { coast: number; apex: number; burn: number; speed: number; points: { x: number; y: number }[] } } | null;
  /** Where the player wants to drive the rover (chosen on the map), if anywhere. */
  driveTarget: number | null;
  /** A launch waiting for the hand-flown ascent. */
  pendingLaunch: { plan: LaunchPlan; ascentModel?: AscentOrbitModel; wind?: number; departure?: DepartureSession } | null;
  /** Fuel the hand-flown ascent cost beyond ECHO's profile (m/s; negative = saved). */
  ascentPenalty: number | null;
  piloting: PilotingRecord;
  practiceReturn: { state: Partial<GameState>; t: number; warpIndex: number } | null;
  /** How the landing at the blue planet went. */
  arrival: { landing: 'clean' | 'rough' | 'rescued' | 'skipped'; site: string; at?: number; coordinate?: ObservationSite; precision?: number } | null;
  /** Chapter 2: the probe sent past the blue planet. */
  probe: ProbeState | null;
  probesLaunched: number;
  /** Every probe flown this run (the sheet may hold readings from any of them). */
  probeLog: ProbeState[];
  /** Chapter 5: the solar camera that times transits. */
  sunCamOn: boolean;
  sunLog: TimedValue[];
  /** Dated shadow observations; legacy records retain their original fields. */
  shadows: ShadowReading[];
  /** Chapter 3: the rover's trip due north (m) for the second gnomon. */
  northTrip: { dist: number; arriveAt: number; from?: number; departAt?: number; planKm?: number; trip?: RoverTrip };
  surfaceMapView: 'camp' | 'north';
  /** Where and how the ship came down in the prologue. */
  camp: CampInfo | null;
  predictions: Prediction[];
  /** Your names for this system's bodies (private). */
  names: SystemNames;
  /** Every finished run, kept across expeditions. */
  atlas: AtlasCard[];
  /** Story logs unlocked (kept across expeditions) and scenes waiting to play. */
  logs: string[];
  storyQueue: string[];
  narrative: Narrative;
  narrativeArchive: NarrativeArchive;
  navigatorName: string;
  adventures: AdventureProfile;
  appearance: Appearance;
  memories: ExpeditionMemories;
  storyPreference: 'scenes' | 'logs';
  /** Acts whose end card the player has seen. */
  actsSeen: number[];
  checkpointsUsed: number;
  rewindsUsed: number;
  /** The player has seen the true values; no more rewinds. */
  debriefSeen: boolean;

  set: (p: Partial<GameState>) => void;
  go: (screen: Screen) => void;
  newGame: (seed: number, settings: Settings, chapter?: number) => void;
  addReading: (r: Omit<Reading, 'id' | 'kept' | 'note'> & { note?: string }) => void;
  toggleReading: (id: string) => void;
  removeReading: (id: string) => void;
  setSheet: (k: PrimaryKey, e: Estimate | undefined) => void;
  say: (line: EchoLine) => void;
  dismissEcho: () => void;
  unlock: (kind: 'codex' | 'achievements', id: string) => void;
}

export const freshSurvival = (lifeDays: number): SurvivalState => ({
  o2: Math.round(lifeDays * 1.02),
  food: Math.round(lifeDays * 1.0),
  power: 80,
  parts: 2,
  salvageLeft: 12,
  upgrades: [],
  greenhouseSince: null,
  leak: false,
  lastDay: 0,
  log: [],
});

const initial = {
  phase: 'title' as Phase,
  accessibility: freshAccessibility(),
  accessUsed: [] as string[],
  runtimeSnapshots: {} as Record<string, unknown>,
  workshopOperation: null as WorkshopOperation | null,
  firstDiscovery: false,
  journeyDiscovery: false,
  journeySheetSeen: false,
  momentsSeen: [],
  crewWelcome: { offered: false, cursor: 0, completed: false },
  resumePhase: undefined as Phase | undefined,
  screen: 'hub' as Screen,
  settings: { difficulty: 'navigator' as Difficulty, survival: false, formulas: true, sound: true },
  seed: 1,
  dailyDate: undefined as string | undefined,
  savedT: 0,
  pacingRecord: null as PacingRecord | null,
  readings: [] as Reading[],
  sheet: {},
  starObs: [],
  skySightings: [] as SkySighting[],
  relayTag: null as RelayTag | null,
  meteorPhotos: [] as MeteorPhoto[],
  auroraPhotos: [] as AuroraPhoto[],
  constellationSketches: [] as ConstellationSketch[],
  pendulumMilestones: [] as string[],
  sharpEyeAwards: {} as SharpEyeAwards,
  sharpEyeNotified: [] as SharpEyeCondition[],
  trackOn: false,
  track: [],
  moonTrackOn: false,
  moonTrack: [],
  occultations: [] as OccultationRecord[],
  eclipseSightings: [] as EclipseSighting[],
  phaseSightings: [] as PhaseSighting[],
  flareSessions: [] as FlareSession[],
  trackGOn: false,
  trackG: [] as TimedValue[],
  moonTrackG: [] as TimedValue[],
  oppPicksG: [] as number[],
  starPar: [] as GameState['starPar'],
  navFix: null as string | null,
  foldJump: null as GameState['foldJump'],
  identified: false,
  oppPicks: [] as number[],
  rover: { dist: 0, target: 0, departAt: 0, arriveAt: 0 },
  missionsDone: [],
  cadetHelp: { warnings: {}, offered: [] } as GameState['cadetHelp'],
  hintsUsed: 0,
  hintsSeen: {},
  lifeExtra: 0,
  checksUsed: 0,
  verificationHistory: [] as VerificationRecord[],
  penaltyDv: 0,
  codex: [],
  achievements: [],
  echo: [],
  seenEcho: [],
  survival: freshSurvival(600),
  outcome: null,
  lastNightLog: -1,
  tutorial: { active: false, step: 0, flags: [], lessons: [] } as TutorialState,
  training: {} as TrainingHistory,
  transitArchive: null as GameState['transitArchive'],
  schoolRewards: freshSchoolRewards(),
  radiusFieldNote: null as RadiusFieldNote | null,
  radiusDiscoveries: null as RadiusDiscoveries | null,
  moonStudies: [] as MoonStudy[],
  retroStudy: null as RetroStudy | null,
  parallaxPair: null as ParallaxPair | null,
  roverOuting: null as RoverOuting | null,
  parallaxInvestigations: [] as ParallaxInvestigationRecord[],
  readingPredictions: {} as ReadingPredictions,
  instrumentSetup: { pendulumScreen: false },
  schoolOpen: null as GameState['schoolOpen'],
  schoolSession: null as GameState['schoolSession'],
  runId: 0,
  chapter: 1,
  campaign: {} as GameState['campaign'],
  camp: null as CampInfo | null,
  probe: null as ProbeState | null,
  pendingLaunch: null as GameState['pendingLaunch'],
  surface: { roverX: null, roverBattery: 120e3, busyUntil: 0, task: null, found: [], collected: [], hopTank: -1, iceLoads: 0, fuelMade: 0, lastRefill: 0 } as GameState['surface'],
  hop: null as GameState['hop'],
  driveTarget: null as number | null,
  ascentPenalty: null as number | null,
  piloting: { assisted: [] } as PilotingRecord,
  practiceReturn: null as GameState['practiceReturn'],
  arrival: null as GameState['arrival'],
  probesLaunched: 0,
  probeLog: [],
  shadows: [] as GameState['shadows'],
  sunCamOn: false,
  sunLog: [] as TimedValue[],
  northTrip: { dist: 0, arriveAt: 0 },
  surfaceMapView: 'camp' as const,
  predictions: [] as Prediction[],
  names: {} as SystemNames,
  atlas: [] as AtlasCard[],
  actsSeen: [] as number[],
  logs: [] as string[],
  storyQueue: [] as string[],
  narrative: freshNarrative(),
  narrativeArchive: { findings: [], read: [] } as NarrativeArchive,
  navigatorName: '',
  adventures: freshAdventures(),
  appearance: freshAppearance(),
  memories: freshMemories(),
  storyPreference: 'logs' as const,
  checkpointsUsed: 0,
  rewindsUsed: 0,
  debriefSeen: false,
};

let nextId = Date.now();

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      ...initial,
      set: (p) => set(p),
      go: (screen) => set(s => ({ screen, ...(s.surface.outpost?.active && screen !== 'observatory' && {
        surface: { ...s.surface, outpost: { ...s.surface.outpost, active: false } },
      }) })),
      newGame: (seed, settings, chapter = 1) => {
        const previous=unfinishedCard(get(),clock.t);
        const archive=previous?[...get().atlas.filter(c=>c.id!==previous.id),previous]:get().atlas;
        clock.t = 0;
        clock.paused = false;
        clock.warpIndex = 3;
        clock.stopAt = Infinity;
        clock.instrumentRate = 1;
        set({
          ...initial,
          narrative: nextNarrative(get(), chapter, settings.campaignRun !== false && !settings.freeRoam),
          narrativeArchive: get().narrativeArchive ?? { findings: [], read: [] },
          crewWelcome: get().crewWelcome ?? initial.crewWelcome,
          navigatorName: get().navigatorName ?? '',
          adventures: get().adventures ?? freshAdventures(),
          appearance: get().appearance ?? freshAppearance(),
          accessibility: normalizeAccessibility(get().accessibility),
          memories: freshMemories(),
          storyPreference: get().storyPreference ?? 'logs',
          phase: 'prologue',
          runId: Date.now(),
          chapter,
          // Chapter 9 is the real Solar System: the sky has its names already.
          names: chapter === 9 ? { star: 'the Sun', home: 'Mars', target: 'Earth', moon: 'the Moon' } : {},
          campaign: get().campaign ?? {},
          seed,
          settings: { ...settings, rulesetVersion: RULESET_VERSION },
          surface: { ...initial.surface, roverBattery: settings.challenges?.includes('rover') ? 60_000 : 120_000 },
          pacingRecord: createPacingRecord(settings, chapter, seed),
          codex: get().codex,
          achievements: get().achievements,
          atlas: archive ?? [],
          logs: get().logs ?? [],
          tutorial: { ...initial.tutorial, lessons: get().tutorial?.lessons ?? [] },
          training: get().training ?? {},
          transitArchive: get().transitArchive ?? null,
          schoolRewards: get().schoolRewards ?? freshSchoolRewards(),
          radiusDiscoveries: get().radiusDiscoveries ?? null,
        });
      },
      addReading: (r) => {
        const before = get().readings;
        set((s) => {
          const { system } = world(s.seed, s.settings.difficulty, s.chapter);
          const observer = s.camp?.coordinate ?? siteLocation(system, 'home', system.site, 'camp');
          const captured = structuredClone(r);
          const reading: Reading = { ...captured, observer: { ...(captured.observer ?? observer) }, id: (() => { while (s.readings.some(reading => reading.id === String(nextId))) nextId++; return String(nextId++); })(), kept: true, note: r.note ?? '' };
          const milestones = s.pendulumMilestones ?? [];
          return { readings: [...s.readings, reading], pendulumMilestones: earnsTwentySwings(reading) && !milestones.includes('twentySwings') ? [...milestones, 'twentySwings'] : milestones };
        });
        const current = get();
        acknowledgeObservation(before, current.readings, current.runId);
      },
      toggleReading: (id) => set((s) => ({ readings: s.readings.map((r) => (r.id === id ? { ...r, kept: !r.kept } : r)) })),
      removeReading: (id) => set((s) => ({ readings: s.readings.filter((r) => r.id !== id) })),
      setSheet: (k, e) =>
        set((s) => {
          const sheet = { ...s.sheet };
          // Never store a value that isn't a number (e.g. a fit over logs taken at one instant).
          if (e && !(Number.isFinite(e.value) && Number.isFinite(e.sigma))) return {};
          if (e) sheet[k] = { ...e, provenance: { recordedAt: clock.t, rules: s.settings.rulesetVersion ?? 1, availableReadingIds: s.readings.filter(r => r.kept && r.key === k).map(r => r.id), source: 'player-entry' } };
          else delete sheet[k];
          return { sheet };
        }),
      say: (line) =>
        set((s) =>
          (s.settings.freeRoam && !s.settings.freeRoamGuidance) || (line.coach && (!modeOf(s.settings.difficulty).coaching || (s.settings.difficulty === 'cadet' && !s.tutorial.active && s.settings.cadetGuidance === false))) ? s : (s.seenEcho.includes(line.id) ? s : { echo: [...s.echo, crewVoice(s, line)], seenEcho: [...s.seenEcho, line.id] })),
      dismissEcho: () => set((s) => ({ echo: s.echo.slice(1) })),
      unlock: (kind, id) => set((s) => (s[kind].includes(id) ? s : { [kind]: [...s[kind], id] } as Partial<GameState>)),
    }),
    {
      name: 'stranded-save-v1',
      version: 3,
      storage: reliableStorage(),
      migrate: (old, version) => ({ ...(old as object), ...(version < 2 ? { tutorial: { active: false, step: 0, flags: [], lessons: [] } } : {}) }) as unknown as GameState,
      merge: (saved, current) => {
        const data = (saved ?? {}) as Partial<GameState>;
        return { ...mergeSaveDefaults(current, data), schoolOpen: null, accessibility: normalizeAccessibility(data.accessibility), accessUsed: data.accessUsed ?? [], adventures: data.adventures ?? freshAdventures(), appearance: { ...freshAppearance(), ...data.appearance }, memories: { ...freshMemories(), ...data.memories }, narrative: { ...freshNarrative(data.chapter ?? 1), ...data.narrative }, narrativeArchive: data.narrativeArchive ?? { findings: [], read: [] } };
      },
      partialize: (s) => {
        const { set: _a, go: _b, newGame: _c, addReading: _d, toggleReading: _e, removeReading: _f, setSheet: _g, say: _h, dismissEcho: _i, unlock: _j, ...rest } = s;
        return { ...rest, savedT: clock.t };
      },
      onRehydrateStorage: () => (state) => {
        if (state) { clock.t = state.savedT; clock.paused = true; }
      },
    },
  ),
);

// Credits belong to the expedition, not to current include/exclude flags.
// Reconcile on evidence/context changes, not every clock save.
let reconcilingSharpEye = false;
function reconcileSharpEye() {
  const s = useGame.getState();
  if (reconcilingSharpEye || s.phase !== 'play') return;
  const awards = earnedSharpEyeAwards(s);
  if (!awards) return;
  reconcilingSharpEye = true;
  try { useGame.setState({ sharpEyeAwards: awards }); } finally { reconcilingSharpEye = false; }
}
useGame.subscribe((s, before) => {
  if (s.readings !== before.readings || s.shadows !== before.shadows || s.runId !== before.runId || s.phase !== before.phase || s.settings !== before.settings || s.schoolSession !== before.schoolSession || s.piloting !== before.piloting || s.tutorial.active !== before.tutorial.active) reconcileSharpEye();
});
reconcileSharpEye();

/** Scatter estimate, conditional on independent repeat observations of a stable
 * quantity. Known revisions share a source; keep the latest kept version once.
 * Equal timestamps/values alone never establish a shared source or independence. */
export function readingStats(readings: Reading[], key: PrimaryKey) {
  const kept = readings.filter((r) => r.key === key && r.kept);
  const finite = kept.filter((r) => Number.isFinite(r.value));
  const sources = new Map<string, Reading>();
  for (const r of finite) {
    const source = r.micrometer?.sightingId ? `image:${r.micrometer.sightingId}`
      : r.parallax?.captureId ? `pair:${r.parallax.captureId}`
      : r.pendulum?.technique?.releaseId ? `release:${r.pendulum.technique.releaseId}` : `reading:${r.id}`;
    sources.set(source, r);
  }
  const rs = [...sources.values()];
  const n = rs.length;
  if (!n) return null;
  const mean = rs.reduce((a, r) => a + r.value, 0) / n;
  const sd = n > 1 ? Math.sqrt(rs.reduce((a, r) => a + (r.value - mean) ** 2, 0) / (n - 1)) : NaN;
  const at = rs.every((r) => Number.isFinite(r.at)) ? rs.reduce((a, r) => a + r.at, 0) / n : undefined;
  return { n, mean, sd, se: sd / Math.sqrt(n), at, raw: kept.length, revisions: finite.length - n, invalid: kept.length - finite.length };
}

// A completed flight snapshot must never be reused by a later flight of the same kind.
useGame.subscribe((state, previous) => {
  if (state.phase === previous.phase || state.phase === 'title' || previous.phase === 'title' || !state.runtimeSnapshots?.[previous.phase]) return;
  const snapshots = { ...state.runtimeSnapshots }; delete snapshots[previous.phase];
  useGame.setState({ runtimeSnapshots: snapshots });
});
