import { CHALLENGE_IDS } from './challenges';
import { MODE_ORDER } from './modes';
import { RULESET_VERSION } from './world';
import type { RunIdentity } from './expeditionRecord';

export function expeditionLink(identity:RunIdentity,base:string) {
  const url=new URL(base);url.hash='';url.search='';
  const i=identity;
  url.searchParams.set('expedition',JSON.stringify({v:1,seed:i.seed,chapter:i.chapter,mode:i.mode,rules:i.rules,scoring:i.scoring,survival:i.survival,challenges:i.challenges,assisted:i.assisted}));
  return url.toString();
}
export function readExpeditionLink(search:string):{identity:RunIdentity;compatible:boolean}|null {
  try {
    const text=new URLSearchParams(search).get('expedition');if(!text||text.length>1600)return null;
    const d=JSON.parse(text);
    if(d.v!==1||!Number.isSafeInteger(d.seed)||d.seed<0||d.seed>4294967295||!Number.isInteger(d.chapter)||d.chapter<1||d.chapter>9||!MODE_ORDER.includes(d.mode)||!Number.isInteger(d.rules)||![1,2].includes(d.scoring)||typeof d.survival!=='boolean'||typeof d.assisted!=='boolean'||!Array.isArray(d.challenges)||d.challenges.length>8||d.challenges.some((c:unknown)=>!CHALLENGE_IDS.includes(c as never))||new Set(d.challenges).size!==d.challenges.length)return null;
    const identity:RunIdentity={seed:d.seed,chapter:d.chapter,mode:d.mode,rules:d.rules,scoring:d.scoring,survival:d.survival,challenges:[...d.challenges].sort(),assisted:d.assisted,practice:false};
    return {identity,compatible:d.rules===RULESET_VERSION&&d.scoring===2};
  } catch { return null; }
}
