import { flushPacing } from '../../game/pacingRecorder';
import type { Difficulty } from '../../engine/types';
import { clock } from '../../game/clock';
import { useGame, type GameState } from '../../game/store';
import type { FlightLeg } from '../../game/piloting';
import { startRun } from './widgets';
import { recordTraining } from '../../game/training';

export function practiceSnapshot() {
  flushPacing();
  const s = useGame.getState();
  const state = Object.fromEntries(Object.entries(s).filter(([key, value]) => typeof value !== 'function' && key !== 'practiceReturn')) as Partial<GameState>;
  return s.practiceReturn ?? { state: JSON.parse(JSON.stringify(state)), t: clock.t, warpIndex: clock.warpIndex };
}

/** Standalone drills preserve the player's existing expedition, including its clock. */
export function startFlightPractice(leg: FlightLeg, difficulty: Difficulty) {
  const s = useGame.getState();
  const back = practiceSnapshot();
  recordTraining(`flight:${leg}`, 'started');
  startRun(316, {
    ...s.settings, difficulty, survival: false, challenges: [], formulas: true,
    freeRoam: true, freeRoamGuidance: false, showTruth: false, campaignRun: false, flightPractice: leg,
  }, 1, () => useGame.setState({ practiceReturn: back, phase: leg === 'ascent' ? 'ascent' : 'landing', pendingLaunch: null, storyQueue: [], echo: [] }));
}

export function leaveFlightPractice() {
  const s = useGame.getState();
  const back = s.practiceReturn;
  if (!back) { useGame.setState({ phase: 'title', savedT: 0 }); return; }
  clock.t = back.t;
  clock.warpIndex = back.warpIndex;
  clock.paused = true;
  clock.stopAt = Infinity;
  const settings = back.state.settings ?? s.settings;
  useGame.setState({
    ...back.state, practiceReturn: null,
    skySightings: back.state.skySightings ?? [],
    pendulumMilestones: back.state.pendulumMilestones ?? [],
    verificationHistory: back.state.verificationHistory ?? [],
    readingPredictions: back.state.readingPredictions ?? {},
    instrumentSetup: back.state.instrumentSetup ?? { pendulumScreen: false },
    adventures: s.adventures,
    atlas: [
      ...(back.state.atlas ?? []).map(card=>s.atlas.find(current=>current.id===card.id)??card),
      ...s.atlas.filter(card=>!(back.state.atlas??[]).some(old=>old.id===card.id)&&card.record?.identity.practice),
    ],
    appearance: s.appearance,
    accessibility: s.accessibility,
    crewWelcome: s.crewWelcome,
    training: s.training,
    schoolRewards: s.schoolRewards,
    radiusDiscoveries: s.radiusDiscoveries ?? null,
    radiusFieldNote: back.state.radiusFieldNote ?? null,
    moonStudies: back.state.moonStudies ?? [],
    retroStudy: back.state.retroStudy ?? null,
    parallaxPair: back.state.parallaxPair ?? null,
    parallaxInvestigations: back.state.parallaxInvestigations ?? [],
    tutorial: { ...(back.state.tutorial ?? { active: false, step: 0, flags: [], lessons: [] }), lessons: [...new Set([...(back.state.tutorial?.lessons ?? []), ...s.tutorial.lessons])] },
    settings: { ...settings, sound: s.settings.sound, musicVolume: s.settings.musicVolume, effectsVolume: s.settings.effectsVolume, flightSensitivity: s.settings.flightSensitivity, flightReducedMotion: s.settings.flightReducedMotion, skyReducedFlicker: s.settings.skyReducedFlicker, skyTrackTrail: s.settings.skyTrackTrail },
  });
  clock.emit();
}
