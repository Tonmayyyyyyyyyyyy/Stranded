import { SaveSettings } from './SaveSettings';
import { SpeechControls } from './SpeechControls';
import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';
import { practiceContext, type Accessibility } from '../../game/accessibility';
import { holdPresentation } from '../../game/presentationPause';
import { localVoices, speak, stopSpeech } from '../../game/speech';
import { AudioSettings } from './AudioSettings';
import { Modal, Toggle } from './widgets';
import { OfflineSettings } from './OfflineSettings';

export function AccessibilitySettings({ contextText = '' }: { contextText?: string }) {
  const s = useGame();
  const p = s.accessibility;
  const set = <K extends keyof Accessibility>(key: K, value: Accessibility[K]) => s.set({ accessibility: { ...p, [key]: value } });
  const [voices, setVoices] = useState(localVoices);
  useEffect(() => {
    const update = () => setVoices(localVoices());
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.addEventListener('voiceschanged', update);
    return () => speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  const toggle = (key: keyof Pick<Accessibility, 'comfortableText' | 'highContrast' | 'reducedMotion' | 'reducedFlicker' | 'largeTargets' | 'captions' | 'haptics' | 'speech' | 'autoCount' | 'steadyPointing' | 'toggleHolds'>, label: string, sub: string) =>
    <Toggle on={p[key]} onChange={v => set(key, v)} label={label} sub={sub} />;
  return <div className="stack access-settings">
    <h2>Make yourself comfortable</h2>
    <p className="muted">These preferences follow you between expeditions and Flight School. Opening this panel pauses the scene. Scientific difficulty stays {s.settings.difficulty}.</p>
    <fieldset><legend>Reading & vision</legend>
      <label className="field">Text size<select aria-label="Text size" value={p.textSize} onChange={e => set('textSize', Number(e.target.value))}><option value={1}>Standard</option><option value={1.15}>Larger · 115%</option><option value={1.3}>Largest · 130%</option></select></label>
      {toggle('comfortableText', 'Comfortable reading', 'A familiar sans-serif font, wider spacing and longer line height. Choose what feels easiest for you.')}
      {toggle('highContrast', 'Stronger panel contrast', 'Opaque panels, brighter text and clear focus outlines. The physical sky keeps its scientific colors.')}
      <label className="field">Chart colors<select aria-label="Chart colors" value={p.palette} onChange={e => set('palette', e.target.value as Accessibility['palette'])}><option value="standard">Original colors</option><option value="distinct">Distinct light palette</option></select></label>
      <p className="faint">Charts also use numbered series, different marks and dash patterns. Open “Data & keyboard controls” for measured values.</p>
      {toggle('largeTargets', 'Larger controls & reticles', 'Larger touch targets and wire grab areas. Angular measurements and object sizes stay unchanged.')}
      {toggle('reducedMotion', 'Reduce decorative motion', 'Quiet transitions and stable cameras; physical motion needed for experiments remains visible.')}
      {toggle('reducedFlicker', 'Reduce flashes & sky flicker', 'Suppress decorative flashes and star twinkling. Seeing blur and weather still affect observations.')}
    </fieldset>
    <fieldset><legend>Sound, captions & speech</legend>
      <AudioSettings settings={s.settings} onChange={settings => s.set({ settings })} />
      {toggle('captions', 'Sound captions', 'Describe meaningful mechanical, radio and equipment cues. Routine button clicks stay quiet.')}
      {toggle('haptics', 'Short tactile cues', 'Optional vibration on count taps, detents, shutters and touchdown. Off by default; unsupported devices use the same visual information.')}
      {toggle('speech', 'Read aloud controls', 'Read crew dialogue, logs and instructions using an on-device voice. No network voice is selected.')}
      {p.speech && <div className="stack">
        <label className="field">On-device voice<select aria-label="On-device voice" value={p.speechVoice} onChange={e => { stopSpeech(); set('speechVoice', e.target.value); }}><option value="">Automatic local voice</option>{voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}</select></label>
        <label className="field">Speech volume · {Math.round(p.speechVolume * 100)}%<input aria-label="Speech volume" type="range" min={0} max={1} step={.05} value={p.speechVolume} onChange={e => { stopSpeech(); set('speechVolume', e.target.valueAsNumber); }} /></label>
        {voices.length === 0 && <p role="status">This browser has no local voice available. Text and captions remain available.</p>}
        <button className="btn small" onClick={() => speak('Navigator, your next discovery begins with a careful observation.')}>Preview speech</button>
        <SpeechControls text={contextText || "Open a log or instruction panel, then open Access to read it aloud."} />
        <p className="faint">Read aloud here reads the panel you came from. Use “Read aloud” on dialogue, or Alt+R to read the selected text/current panel. Alt+S stops speech.</p>
      </div>}
    </fieldset>
    <fieldset><legend>Hands-on controls</legend>
      {toggle('steadyPointing', 'Fine pointing & steady hands', 'Slower telescope aiming and a steady horizon reticle. Seeing, refraction and alignment judgment remain yours; horizon readings record stabilization.')}
      {toggle('toggleHolds', 'Tap to hold controls', 'Tap steering or drive once to engage, again to release. Opposite directions release each other; pause, blur and leaving the view release all controls.')}
      {toggle('autoCount', 'Pendulum swing counter', 'Count full observed cycles automatically. You still choose the length, release and timing endpoints. Recorded as a measurement method, with no flight-score penalty.')}
      <label className="field">Pendulum practice pace<select aria-label="Pendulum practice pace" value={p.practiceSpeed} onChange={e => set('practiceSpeed', Number(e.target.value) as 1 | .5)}><option value={1}>Normal · 1×</option><option value={.5}>Slow practice · ½×</option></select></label>
      <p className="faint">Slow practice works only in Flight School and Free Roam. Bob, stopwatch and unpaused expedition time use the same scale. {practiceContext(s) ? 'This is a practice context.' : 'This expedition always uses normal experiment time.'}</p>
      <p>For relaxed reserves, choose Free Roam from the title screen: no deadline or campaign score. Scored difficulty budgets are never silently enlarged. Automated counting and slow trials are recorded with readings and in the Journal.</p>
    </fieldset>
    <fieldset><legend>Device & offline play</legend>
      <label className="field">Canvas detail<select aria-label="Canvas detail" value={p.quality} onChange={e => set('quality', e.target.value as Accessibility['quality'])}><option value="auto">Balanced · up to 1.5× pixels</option><option value="high">Detailed · up to 2× pixels</option><option value="low">Light · 1× pixels</option></select></label>
      <p className="faint">Lower detail reduces rendering work, preserving the same physics, measurements and input coordinates. Browser zoom also works.</p>
      <OfflineSettings /><SaveSettings />
    </fieldset>
  </div>;
}

export function AccessLauncher() {
  const [open, setOpen] = useState(false);
  const [contextText, setContextText] = useState('');
  const launch = () => {
    const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
    const source = panels.at(-1) ?? document.querySelector<HTMLElement>('.tool-side, .story-card, .title-wrap, .screen');
    setContextText(window.getSelection()?.toString() || source?.innerText || 'No text panel is open.');
    setOpen(true);
  };
  useEffect(() => { if (open) return holdPresentation(); }, [open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'F2') { e.preventDefault(); if (open) { stopSpeech(); setOpen(false); } else launch(); }
      if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); stopSpeech(); }
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
        const source = panels.at(-1) ?? document.querySelector<HTMLElement>('.tool-side, .story-card, .title-wrap, .screen');
        speak(window.getSelection()?.toString() || source?.innerText || 'No text panel is open.');
      }
    };
    const show = launch;
    window.addEventListener('stranded-access', show);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('stranded-access', show); };
  }, [open]);
  return <>
    {open && <Modal top access={false} onClose={() => { stopSpeech(); setOpen(false); }} className="access-modal"><AccessibilitySettings contextText={contextText} /></Modal>}
  </>;
}
