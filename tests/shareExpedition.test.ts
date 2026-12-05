import { describe, expect, it } from 'vitest';
import { expeditionLink, readExpeditionLink } from '../src/game/shareExpedition';
import { SCORING_VERSION, type RunIdentity } from '../src/game/expeditionRecord';
import { RULESET_VERSION } from '../src/game/world';
import { MODE_ORDER } from '../src/game/modes';

const identity:RunIdentity={seed:316,chapter:1,mode:'cadet',rules:RULESET_VERSION,scoring:SCORING_VERSION,survival:false,challenges:[],assisted:false,practice:false,methods:[]};
const base='https://stranded-astro.games/';
const query='?seed=316&ch=1&mode=cadet&rules=12&score=3';
const legacy=(i=identity)=>'?expedition='+encodeURIComponent(JSON.stringify({v:1,seed:i.seed,chapter:i.chapter,mode:i.mode,rules:i.rules,scoring:i.scoring,survival:i.survival,challenges:i.challenges,assisted:i.assisted,methods:i.methods}));
const parse=(i:RunIdentity)=>readExpeditionLink(new URL(expeditionLink(i,base)).search);

describe('readable, versioned expedition links',()=>{
  it('writes the agreed readable URL, removes unrelated state and omits unused options',()=>{
    expect(expeditionLink(identity,base+'?answer=PRIVATE&expedition=old&utm_source=facebook#secret')).toBe(base+query);
    expect(readExpeditionLink(query)).toEqual({identity,compatible:true});
    expect(expeditionLink(identity,base).length).toBeLessThan(legacy().length);
  });
  it('preserves all modes, chapters, seed boundaries and nondefault context',()=>{
    for(const mode of MODE_ORDER)for(let chapter=1;chapter<=9;chapter++)for(const seed of [0,316,4294967295]){
      const i:RunIdentity={...identity,seed,chapter,mode,survival:true,assisted:true,challenges:['seeing','stopwatch'],methods:['horizon-steady-hands','pendulum-auto-count']};
      expect(parse(i)).toEqual({identity:i,compatible:true});
    }
    expect(readExpeditionLink(query+'&survival=0&assisted=0')).toEqual({identity,compatible:true});
  });
  it('continues to read legacy JSON, including records without method metadata',()=>{
    const i:RunIdentity={...identity,chapter:7,mode:'astronomer',survival:true,challenges:['handFit'],assisted:true,methods:['pendulum-auto-count']};
    expect(readExpeditionLink(legacy(i))).toEqual({identity:i,compatible:true});
    const old=JSON.parse(decodeURIComponent(legacy().split('=')[1]));delete old.methods;
    expect(readExpeditionLink('?expedition='+encodeURIComponent(JSON.stringify(old)))).toEqual({identity,compatible:true});
    expect(readExpeditionLink(legacy()+'&fbclid=tracking')).toEqual({identity,compatible:true});
  });
  it('identifies unsupported rule or scoring versions without silently upgrading them',()=>{
    for(const old of [{rules:11,scoring:1},{rules:12,scoring:2},{rules:999,scoring:999}]){
      const i={...identity,...old};
      expect(parse(i)).toEqual({identity:i,compatible:false});
      expect(readExpeditionLink(legacy(i))).toEqual({identity:i,compatible:false});
    }
  });
  it('requires the five identity fields and strictly reads integer and boolean values',()=>{
    for(const key of ['seed','ch','mode','rules','score']){
      const p=new URLSearchParams(query);p.delete(key);expect(readExpeditionLink(p.toString())).toBeNull();
    }
    for(const [key,values] of Object.entries({seed:['','-1','4294967296','1.5','0x10','1e2',' 316'],ch:['0','10','1.1'],mode:['','expert'],rules:['','0','-1','12.0','Infinity'],score:['','0','3.0','NaN'],survival:['','true','2'],assisted:['','false','-1']})){
      for(const value of values){const p=new URLSearchParams(query);p.set(key,value);expect(readExpeditionLink(p.toString()),`${key}=${value}`).toBeNull();}
    }
  });
  it('rejects ambiguous fields, unknown or duplicate modifiers and invalid old payloads',()=>{
    for(const key of ['seed','ch','mode','rules','score','survival','challenges','assisted','methods']){
      expect(readExpeditionLink(query+`&${key}=1&${key}=1`)).toBeNull();
      expect(readExpeditionLink(legacy()+`&${key}=1`)).toBeNull();
    }
    for(const suffix of ['&challenges=','&challenges=seeing,seeing','&challenges=unknown','&methods=','&methods=unknown','&methods=pendulum-auto-count,pendulum-auto-count'])expect(readExpeditionLink(query+suffix)).toBeNull();
    for(const payload of ['null','[]','{}','not-json',JSON.stringify({...JSON.parse(decodeURIComponent(legacy().split('=')[1])),v:2})])expect(readExpeditionLink('?expedition='+encodeURIComponent(payload))).toBeNull();
    expect(readExpeditionLink(legacy()+legacy().replace('?','&'))).toBeNull();
    expect(readExpeditionLink('?daily=invalid')).toBeNull();
    expect(readExpeditionLink(query+'&utm_source=facebook&fbclid=tracking')).toEqual({identity,compatible:true});
  });
  it('extracts setup only from old links and never turns them into saved progress',()=>{
    const payload={v:1,...identity,navigator:'PRIVATE',sheet:{g:9.81},story:['SECRET'],photos:['PRIVATE']};
    const parsed=readExpeditionLink('?expedition='+encodeURIComponent(JSON.stringify(payload)))!;
    expect(parsed).toEqual({identity,compatible:true});
    const clean=expeditionLink(parsed.identity,base);
    for(const secret of ['PRIVATE','SECRET','9.81','photos','sheet','story'])expect(clean).not.toContain(secret);
  });
});
