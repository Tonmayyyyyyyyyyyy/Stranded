import { afterEach, describe, expect, it } from 'vitest';
import { dailyDateKey, dailySeed, parseDailyDate, RULESET_VERSION } from '../src/game/world';
import { dailyIdentity, expeditionLink, readExpeditionLink } from '../src/game/shareExpedition';
import { identityOf, SCORING_VERSION } from '../src/game/expeditionRecord';
import { useGame } from '../src/game/store';
import { clock } from '../src/game/clock';

const date=new Date('2026-12-05T23:59:59.999Z');
const next=new Date('2026-12-06T00:00:00.000Z');
const initial=useGame.getState(),initialTime=clock.t;
afterEach(()=>{useGame.setState(initial);clock.t=initialTime;});

describe('Daily calendar and versioned challenge links',()=>{
  it('turns over at UTC midnight / Bangladesh 06:00, independent of the input offset',()=>{
    expect(dailyDateKey(new Date('2026-12-06T05:59:59.999+06:00'))).toBe('2026-12-05');
    expect(dailyDateKey(new Date('2026-12-06T06:00:00+06:00'))).toBe('2026-12-06');
    expect(dailySeed(date)).toBe(dailySeed(new Date('2026-12-05T00:00:00Z')));
    expect(dailySeed(date)).not.toBe(dailySeed(next));
  });
  it('removes ambiguous month/day keys and computes exact 32-bit products',()=>{
    expect(dailySeed(new Date('2026-01-11T00:00:00Z'))).not.toBe(dailySeed(new Date('2026-11-01T00:00:00Z')));
    const seen=new Set<number>();
    for(let t=Date.UTC(2026,0,1);t<Date.UTC(2027,0,1);t+=86400000){
      const d=new Date(t),key=Number(d.toISOString().slice(0,10).replaceAll('-',''));
      const oracle=Number((BigInt(key)*2654435761n)&0xffffffffn);
      expect(dailySeed(d)).toBe(oracle);seen.add(dailySeed(d));
    }
    expect(seen.size).toBe(365);
  });
  it('validates real calendar dates instead of allowing rollover or locale parsing',()=>{
    expect(parseDailyDate('2024-02-29')?.toISOString()).toBe('2024-02-29T00:00:00.000Z');
    for(const key of ['2026-02-29','2026-02-30','2026-13-01','2026-00-10','2026-12-00','2026-1-11','2026-12-05T00:00Z','0000-01-01','1','today',''])expect(parseDailyDate(key)).toBeNull();
    expect(()=>dailySeed(new Date(NaN))).toThrow();
  });
  it('resolves the current-day shortcut once with beginner defaults and a frozen date',()=>{
    const a=readExpeditionLink('?daily=1',date)!;
    expect(a).toEqual({identity:{seed:dailySeed(date),chapter:1,mode:'cadet',rules:RULESET_VERSION,scoring:SCORING_VERSION,survival:false,challenges:[],assisted:false,practice:false,methods:[],dailyDate:'2026-12-05'},compatible:true});
    const pinned=expeditionLink(a.identity,'https://stranded-astro.games/');
    expect(pinned).toContain('daily=2026-12-05');expect(pinned).not.toContain('daily=1');
    expect(readExpeditionLink(pinned.split('?')[1],next)).toEqual(a);
    expect(readExpeditionLink('?daily=1',next)?.identity.dailyDate).toBe('2026-12-06');
    expect(a.identity.dailyDate).toBe('2026-12-05');
  });
  it('retains selected settings and historical versions in dated shares',()=>{
    const i={...dailyIdentity(date,{chapter:7,mode:'astronomer',survival:true,challenges:['seeing']}),assisted:true,methods:['pendulum-auto-count']};
    expect(readExpeditionLink(new URL(expeditionLink(i,'https://example.test')).search,next)).toEqual({identity:i,compatible:true});
    expect(readExpeditionLink('?daily=1&ch=7&mode=astronomer&survival=1&challenges=seeing',date)?.identity).toEqual({...i,assisted:false,methods:[]});
    const old={...i,rules:11,scoring:1};expect(readExpeditionLink(new URL(expeditionLink(old,'https://example.test')).search,next)).toEqual({identity:old,compatible:false});
  });
  it('rejects ambiguous dates, invalid contexts and mislabeled seeds',()=>{
    const pinned=new URL(expeditionLink(dailyIdentity(date),'https://example.test'));
    pinned.searchParams.set('seed','1');expect(readExpeditionLink(pinned.search)).toBeNull();
    for(const q of ['?daily=1&seed=316','?daily=1&daily=1','?daily=2026-12-05','?daily=1&mode=unknown','?daily=1&ch=0','?daily=1&rules=','?daily=1&score=-1','?daily=1&survival=yes','?daily=1&methods=unknown'])expect(readExpeditionLink(q,date)).toBeNull();
    expect(readExpeditionLink('?daily=1&score=99',date)?.compatible).toBe(false);
  });
  it('leaves pre-existing seed links independent of the new Daily calendar',()=>{
    const old={...dailyIdentity(date),seed:123456789};delete old.dailyDate;
    const link=new URL(expeditionLink(old,'https://example.test')).search;
    expect(readExpeditionLink(link,date)).toEqual(readExpeditionLink(link,next));
    expect(readExpeditionLink(link)?.identity.seed).toBe(123456789);
  });
  it('keeps the date in saved identities but clears it for an ordinary new run',()=>{
    const i=dailyIdentity(date);useGame.setState({seed:i.seed,dailyDate:i.dailyDate});
    expect(identityOf(useGame.getState()).dailyDate).toBe('2026-12-05');
    useGame.getState().newGame(316,{...initial.settings,sound:false},1);
    expect(useGame.getState().dailyDate).toBeUndefined();expect(identityOf(useGame.getState()).dailyDate).toBeUndefined();
  });
});
