import type { Difficulty } from '../engine/types';
import type { GameState } from './store';
import type { ConstellationSketch } from './constellationSketch';
import type { ChallengeId } from './challenges';

export interface RunIdentity {
  seed: number; chapter: number; mode: Difficulty; rules: number; scoring: number;
  survival: boolean; challenges: ChallengeId[]; assisted: boolean; practice: boolean;
  methods?: string[];
  dailyDate?: string;
}
export interface JournalEntry { id: string; at: number; title: string; text: string; author?: string; snapshot?: boolean }
export interface PhotoMemory { id: string; at: number; title: string; location: string; caption?: string; source?: string; conditions?: string }
export interface JournalEdits { hidden: string[]; captions: Record<string, string> }
export interface ActivityMedal {
  id: string; kind: 'ascent' | 'landing' | 'burn' | 'tow' | 'rover' | 'hop';
  tier: 'bronze' | 'silver' | 'gold'; assisted: boolean; at: number;
  detail: string; next: string; context: string; quality: number;
}
export interface ExpeditionRecord {
  identity: RunIdentity; title: string; navigator: string; ship: string; elapsed: number;
  chapterName: string; entries: JournalEntry[]; photos: PhotoMemory[];
  sketches: ConstellationSketch[]; edits: JournalEdits; medals: ActivityMedal[];
  crew: string[]; accent: string; route?: { depart: number; duration: number; family: string };
  inputCount: number; revealed: boolean;
}
export interface ExpeditionMemories { photos: PhotoMemory[]; edits: JournalEdits; medals: ActivityMedal[] }
export const freshMemories = (): ExpeditionMemories => ({ photos: [], edits: { hidden: [], captions: {} }, medals: [] });
export interface Appearance { color: 'blue' | 'copper' | 'sage' | 'violet'; patch: 'horizon' | 'orbit' | 'field' | 'home'; shipAlias: string }
export const freshAppearance = (): Appearance => ({ color: 'blue', patch: 'horizon', shipAlias: '' });
export const ACCENTS = { blue: '#8fc8ec', copper: '#efb58b', sage: '#a9c6a4', violet: '#c6b7e7' };
export const SCORING_VERSION = 3;
export const identityOf = (s: GameState): RunIdentity => ({ seed: s.seed, chapter: s.chapter, mode: s.settings.difficulty,
  rules: s.settings.rulesetVersion ?? 1, scoring: (s.settings.rulesetVersion ?? 1) >= 12 ? SCORING_VERSION : 1,
  survival: s.settings.survival, challenges: [...new Set(s.settings.challenges ?? [])].sort(),
  methods: [...new Set(s.accessUsed ?? [])].sort(),
  ...(s.dailyDate ? { dailyDate: s.dailyDate } : {}),
  assisted: !!s.piloting.assisted.length, practice: !!(s.tutorial.active || s.settings.freeRoam || s.settings.flightPractice || s.schoolSession) });
export const identityKey = (i: RunIdentity) => [i.seed, i.chapter, i.mode, i.rules, i.scoring, i.survival ? 1 : 0, i.challenges.join(','), i.assisted ? 1 : 0, i.practice ? 1 : 0, ...((i.methods?.length ?? 0) ? [`methods=${[...i.methods!].sort().join(',')}`] : [])].join(':');
