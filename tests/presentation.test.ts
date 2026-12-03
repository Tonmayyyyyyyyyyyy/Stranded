import { afterEach, describe, expect, it, vi } from 'vitest';
import { canvasDpr, experimentSpeed, freshAccessibility, normalizeAccessibility } from '../src/game/accessibility';
import { cycleCounter, observeCycle } from '../src/game/swingCounter';
import { holdPresentation, isPresentationPaused, isPresentationPausedExcept, presentationNow } from '../src/game/presentationPause';
import { useGame } from '../src/game/store';
import { identityKey, identityOf } from '../src/game/expeditionRecord';
import { readExpeditionLink, expeditionLink } from '../src/game/shareExpedition';
import { createFlightInput } from '../src/game/flightInput';
import { resumeRecap } from '../src/game/resumeRecap';
import { manualFlightRequired } from '../src/game/piloting';
import { loadSlot, saveSlot } from '../src/game/checkpoints';
import { leaveFlightPractice, practiceSnapshot } from '../src/ui/common/flightPractice';
const original = useGame.getState();
afterEach(() => { useGame.setState(original); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('motor access and scientific rules', () => {
  it('keeps normal timing and hard-mode requirements in every scored difficulty', () => {
    for (const difficulty of ['stargazer', 'cadet', 'navigator', 'astronomer', 'legend'] as const) {
      const s = { ...original, settings: { ...original.settings, difficulty, rulesetVersion: 12, freeRoam: false }, accessibility: { ...freshAccessibility(), practiceSpeed: .5 as const, autoCount: true, steadyPointing: true, toggleHolds: true } };
      expect(experimentSpeed(s)).toBe(1);
      expect(manualFlightRequired(s)).toBe(manualFlightRequired({ ...s, accessibility: freshAccessibility() } as typeof s));
      expect(identityOf(s).assisted).toBe(false);
      expect(experimentSpeed({ ...s, settings: { ...s.settings, freeRoam: true } })).toBe(.5);
    }
  });
  it('counts full observed cycles at arbitrary start phases and frequencies, independently of frame rate', () => {
    for (const phase of [0, .7, 2, 4.8]) for (const hz of [.3, .8, 1.5]) {
      const c = cycleCounter();
      for (let i = 0; i <= 12150; i++) {
        const t = i / 1000 / hz, a = 2 * Math.PI * hz * t + phase;
        observeCycle(c, .1 * Math.cos(a), -.1 * 2 * Math.PI * hz * Math.sin(a));
      }
      expect(c.cycles).toBe(12);
    }
    const c = cycleCounter(); observeCycle(c, 0, 0); observeCycle(c, NaN, 1); expect(c.cycles).toBe(0);
  });
  it('records methods independently from the current preference and compares like methods', () => {
    const s = { ...original, accessUsed: ['pendulum-auto-count', 'horizon-steady-hands'] };
    const i = identityOf(s);
    expect(i.methods).toEqual(['horizon-steady-hands', 'pendulum-auto-count']); expect(i.assisted).toBe(false);
    expect(identityKey(i)).not.toBe(identityKey(identityOf(original)));
    expect(readExpeditionLink(new URL(expeditionLink(i, 'https://example.test/game/')).search)?.identity.methods).toEqual(i.methods);
    const bad = new URL(expeditionLink(i, 'https://example.test')); const data = JSON.parse(bad.searchParams.get('expedition')!); data.methods = ['unknown-automation']; bad.searchParams.set('expedition', JSON.stringify(data));
    expect(readExpeditionLink(bad.search)).toBeNull();
  });
  it('keeps preferences across a new game, checkpoint and practice return, and method history through rewind', () => {
    const storage = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) });
    useGame.setState({ accessibility: { ...freshAccessibility(), largeTargets: true } });
    useGame.getState().newGame(316, { ...original.settings, sound: false });
    expect(useGame.getState().accessibility.largeTargets).toBe(true);
    saveSlot(0);
    useGame.setState({ accessUsed: ['pendulum-auto-count'], accessibility: { ...useGame.getState().accessibility, highContrast: true } });
    loadSlot(0);
    expect(useGame.getState().accessUsed).toContain('pendulum-auto-count'); expect(useGame.getState().accessibility.highContrast).toBe(true);
    const back = practiceSnapshot();
    useGame.setState({ practiceReturn: back, accessibility: { ...useGame.getState().accessibility, speechVolume: .2 } });
    leaveFlightPractice(); expect(useGame.getState().accessibility.speechVolume).toBe(.2);
  });
  it('makes toggle steering mutually exclusive and clears thrust at a stop', () => {
    const c = createFlightInput(); c.toggle('left'); expect(c.held.left).toBe(true);
    c.toggle('right'); expect(c.held).toEqual({ left: false, right: true, thrust: false });
    c.toggle('right'); expect(c.held.right).toBe(false);
    c.toggle('thrust'); expect(c.throttle).toBe(1); c.cutThrottle(); expect(c.throttle).toBe(0);
    c.toggle('left'); c.toggle('thrust'); c.clear(); expect(c.held).toEqual({ left: false, right: false, thrust: false });
  });
});

describe('presentation contracts', () => {
  it('lets an activity ignore only its own hold while save/settings and other activities still suspend it', () => {
    vi.spyOn(performance, 'now').mockReturnValue(100);
    const owner = {}, release = holdPresentation(owner);
    expect(isPresentationPaused()).toBe(true);
    expect(isPresentationPausedExcept(owner)).toBe(false);
    const settings = holdPresentation();
    expect(isPresentationPausedExcept(owner)).toBe(true);
    settings(); settings();
    expect(isPresentationPausedExcept(owner)).toBe(false);
    const other = holdPresentation({});
    expect(isPresentationPausedExcept(owner)).toBe(true);
    other(); release(); release();
    expect(isPresentationPaused()).toBe(false);
  });
  it('pauses virtual instrument time with nested dialogs and idempotent release', () => {
    let now = 100; vi.spyOn(performance, 'now').mockImplementation(() => now);
    const start = presentationNow(), release = holdPresentation(); now += 4000;
    const nested = holdPresentation(); expect(presentationNow()).toBe(start);
    release(); release(); now += 500; expect(isPresentationPaused()).toBe(true); expect(presentationNow()).toBe(start);
    nested(); now += 250; expect(isPresentationPaused()).toBe(false); expect(presentationNow() - start).toBe(250);
  });
  it('bounds saved preferences and device pixel work', () => {
    expect(normalizeAccessibility({ textSize: NaN, speechVolume: 100 }).textSize).toBe(1);
    expect(normalizeAccessibility({ speechVolume: 100 }).speechVolume).toBe(1);
    expect(canvasDpr(3, 'low')).toBe(1); expect(canvasDpr(3, 'auto')).toBe(1.5); expect(canvasDpr(3, 'high')).toBe(2);
  });
  it('builds a recap from acquired evidence, excluding discarded readings and hidden forecast answers', () => {
    const s = { ...original, phase: 'play' as const, readings: [{ id: 'kept', key: 'g' as const, at: 12, value: 9, kept: true, note: 'Measured at the rig' }, { id: 'discarded', key: 'g' as const, at: 20, value: 987654, kept: false, note: 'do not show' }], predictions: [{ id: 'forecast', kind: 'retro' as const, made: 1, due: 87654321, value: 123, sigma: 4 }], narrative: { ...original.narrative, findings: [{ id: 'trace', chapter: 1, at: 1, observer: 'june' as const, observation: 'A track in the dust.', inference: 'A visitor.', question: 'Who was here?' }] } };
    const r = resumeRecap(s, 50), text = JSON.stringify(r);
    expect(text).toContain('Measured at the rig'); expect(text).toContain('123'); expect(text).toContain('Who was here?');
    expect(text).not.toContain('987654'); expect(text).not.toContain('87654321'); expect(text).not.toContain('Mira');
    expect(resumeRecap({ ...s, narrative: original.narrative }, 50).question).toBeUndefined();
  });
});

import { localVoices, speak, speechState, stopSpeech, pauseSpeech } from '../src/game/speech';
it('uses only local voices, keeps speech volume separate, and supports pause/stop/fallback', () => {
  const utterances: { voice: { localService: boolean }; volume: number }[] = [];
  const synth = { getVoices: () => [{ name: 'Cloud', voiceURI: 'remote', lang: 'en-US', localService: false }, { name: 'Local', voiceURI: 'local', lang: 'en-US', localService: true }], cancel: vi.fn(), pause: vi.fn(), resume: vi.fn(), speak: (u: typeof utterances[number]) => utterances.push(u) };
  vi.stubGlobal('speechSynthesis', synth); vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} }); vi.stubGlobal('document', { hidden: false });
  useGame.setState({ settings: { ...original.settings, sound: true }, accessibility: { ...freshAccessibility(), speech: true, speechVoice: 'remote', speechVolume: .3 } });
  expect(localVoices()).toHaveLength(1); speak('Ada. Our air reserve is steady.');
  expect(utterances[0].voice.localService).toBe(true); expect(utterances[0].volume).toBe(.3);
  pauseSpeech(); expect(synth.pause).toHaveBeenCalledOnce(); pauseSpeech(); expect(synth.resume).toHaveBeenCalledOnce();
  stopSpeech(); expect(speechState().active).toBe(false);
  synth.getVoices = () => []; speak('Text remains available.'); expect(speechState().active).toBe(false); expect(utterances).toHaveLength(1);
});
