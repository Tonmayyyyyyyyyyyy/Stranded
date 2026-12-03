import { MEASUREMENT_METHODS } from './accessibility';
import { CHALLENGE_IDS } from './challenges';
import { MODE_ORDER } from './modes';
import { RULESET_VERSION } from './world';
import { SCORING_VERSION, type RunIdentity } from './expeditionRecord';

export function expeditionLink(identity:RunIdentity,base:string) {
  const url=new URL(base);url.hash='';url.search='';
  const i=identity;
  url.searchParams.set('expedition',JSON.stringify({v:1,seed:i.seed,chapter:i.chapter,mode:i.mode,rules:i.rules,scoring:i.scoring,survival:i.survival,challenges:i.challenges,assisted:i.assisted,methods:i.methods??[]}));
  return url.toString();
}
export function readExpeditionLink(search:string):{identity:RunIdentity;compatible:boolean}|null {
  try {
    const text=new URLSearchParams(search).get('expedition');if(!text||text.length>1600)return null;
    const d=JSON.parse(text);
    if(d.v!==1||!Number.isSafeInteger(d.seed)||d.seed<0||d.seed>4294967295||!Number.isInteger(d.chapter)||d.chapter<1||d.chapter>9||!MODE_ORDER.includes(d.mode)||!Number.isInteger(d.rules)||![1,2,SCORING_VERSION].includes(d.scoring)||typeof d.survival!=='boolean'||typeof d.assisted!=='boolean'||!Array.isArray(d.challenges)||d.challenges.length>8||d.challenges.some((c:unknown)=>!CHALLENGE_IDS.includes(c as never))||new Set(d.challenges).size!==d.challenges.length)return null;
    if(d.methods!==undefined&&(!Array.isArray(d.methods)||d.methods.length>Object.keys(MEASUREMENT_METHODS).length||d.methods.some((m:unknown)=>typeof m!=='string'||!Object.hasOwn(MEASUREMENT_METHODS,m))||new Set(d.methods).size!==d.methods.length))return null;
    const identity:RunIdentity={seed:d.seed,chapter:d.chapter,mode:d.mode,rules:d.rules,scoring:d.scoring,survival:d.survival,challenges:[...d.challenges].sort(),assisted:d.assisted,practice:false,methods:[...(d.methods??[])].sort()};
    return {identity,compatible:d.rules===RULESET_VERSION&&d.scoring===SCORING_VERSION};
  } catch { return null; }
}
