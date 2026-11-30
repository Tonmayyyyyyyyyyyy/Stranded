import { DAY } from '../engine/constants';
import { salvage, UPGRADES } from './survival';
import type { GameState } from './store';
export interface WorkshopOperation { kind: 'salvage' | 'repair' | 'build'; due: number; upgrade?: string }
export function planWorkshop(s: GameState, kind: WorkshopOperation['kind'], at: number, upgrade?: string): WorkshopOperation | null {
  if (s.phase !== 'play' || s.workshopOperation || !s.settings.survival) return null;
  if (kind === 'salvage' && s.survival.salvageLeft <= 0) return null;
  if (kind === 'repair' && (!s.survival.leak || s.survival.parts < 1)) return null;
  if (kind === 'build') {
    const definition=UPGRADES.find(u=>u.id===upgrade);
    if (!definition || s.survival.parts < definition.cost || s.survival.upgrades.includes(definition.id)) return null;
  }
  return {kind,due:at+(kind==='build'?DAY:.5*DAY),...(upgrade?{upgrade}:{})};
}
export function settleWorkshop(s: GameState, at: number): Partial<GameState> {
  const op=s.workshopOperation;
  if (!op || at < op.due || s.phase!=='play') return {};
  let survival=s.survival;
  if (op.kind==='salvage') survival=salvage(s).survival;
  if (op.kind==='repair' && survival.leak && survival.parts>=1) survival={...survival,parts:survival.parts-1,leak:false};
  if (op.kind==='build') {
    const definition=UPGRADES.find(u=>u.id===op.upgrade);
    if (definition && survival.parts>=definition.cost && !survival.upgrades.includes(definition.id)) survival={...survival,parts:survival.parts-definition.cost,upgrades:[...survival.upgrades,definition.id],greenhouseSince:definition.id==='greenhouse'?op.due:survival.greenhouseSince};
  }
  return {survival,workshopOperation:null};
}
