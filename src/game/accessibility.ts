import type { GameState } from './store';

/** Player preferences, separate from scientific difficulty and expedition rules. */
export interface Accessibility {
  textSize: number;
  comfortableText: boolean;
  highContrast: boolean;
  palette: 'standard' | 'distinct';
  reducedMotion: boolean;
  reducedFlicker: boolean;
  largeTargets: boolean;
  captions: boolean;
  haptics: boolean;
  speech: boolean;
  speechVolume: number;
  speechVoice: string;
  autoCount: boolean;
  steadyPointing: boolean;
  toggleHolds: boolean;
  practiceSpeed: 1 | 0.5;
  quality: 'auto' | 'high' | 'low';
}
export const freshAccessibility = (): Accessibility => ({
  textSize: 1, comfortableText: false, highContrast: false, palette: 'standard',
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  reducedFlicker: false, largeTargets: false, captions: false, haptics: false,
  speech: false, speechVolume: .8, speechVoice: '', autoCount: false,
  steadyPointing: false, toggleHolds: false, practiceSpeed: 1, quality: 'auto',
});
export function normalizeAccessibility(value?: Partial<Accessibility>): Accessibility {
  const p = { ...freshAccessibility(), ...value };
  p.textSize = [1, 1.15, 1.3].includes(p.textSize) ? p.textSize : 1;
  p.speechVolume = Number.isFinite(p.speechVolume) ? Math.max(0, Math.min(1, p.speechVolume)) : .8;
  p.practiceSpeed = p.practiceSpeed === .5 ? .5 : 1;
  p.palette = p.palette === 'distinct' ? 'distinct' : 'standard';
  p.quality = ['auto', 'high', 'low'].includes(p.quality) ? p.quality : 'auto';
  return p;
}
export const practiceContext = (s: Pick<GameState, 'settings' | 'tutorial' | 'schoolSession'>) =>
  !!(s.settings.freeRoam || s.settings.flightPractice || s.tutorial.active || s.schoolSession);
export const experimentSpeed = (s: Pick<GameState, 'accessibility' | 'settings' | 'tutorial' | 'schoolSession'>) =>
  practiceContext(s) ? s.accessibility.practiceSpeed : 1;
export const CHART_PALETTE = ['#8ed8ff', '#ffd580', '#efb8ed', '#a8e6ba', '#f7b4a4', '#c6c1ff'];
/** Display settings read by renderers without subscribing React on every frame. */
export const presentation = { ...freshAccessibility() };
export function canvasDpr(pixelRatio: number, quality = presentation.quality) {
  const cap = quality === 'low' ? 1 : quality === 'auto' ? 1.5 : 2;
  return Math.max(1, Math.min(Number.isFinite(pixelRatio) ? pixelRatio : 1, cap));
}

export const MEASUREMENT_METHODS: Record<string, string> = {
  'pendulum-auto-count': 'Automatic observed swing counter',
  'pendulum-half-speed': 'Half-speed pendulum practice',
  'horizon-steady-hands': 'Steady horizon reticle',
};
export const measurementMethodLabel = (id: string) => MEASUREMENT_METHODS[id] ?? id;
