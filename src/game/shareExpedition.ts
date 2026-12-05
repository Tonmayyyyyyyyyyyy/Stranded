import { MEASUREMENT_METHODS } from './accessibility';
import { CHALLENGE_IDS } from './challenges';
import { MODE_ORDER } from './modes';
import { RULESET_VERSION } from './world';
import { SCORING_VERSION, type RunIdentity } from './expeditionRecord';

export function expeditionLink(identity:RunIdentity,base:string) {
  const url=new URL(base);url.hash='';url.search='';
  const i=identity;
  url.searchParams.set('seed',String(i.seed));
  url.searchParams.set('ch',String(i.chapter));
  url.searchParams.set('mode',i.mode);
  url.searchParams.set('rules',String(i.rules));
  url.searchParams.set('score',String(i.scoring));
  if(i.survival)url.searchParams.set('survival','1');
  if(i.challenges.length)url.searchParams.set('challenges',i.challenges.join(','));
  if(i.assisted)url.searchParams.set('assisted','1');
  if(i.methods?.length)url.searchParams.set('methods',i.methods.join(','));
  return url.toString();
}

const SHORT_KEYS=['seed','ch','mode','rules','score','survival','challenges','assisted','methods'];
function integerParam(params:URLSearchParams,key:string) {
  const value=params.get(key);
  return value!==null&&/^(0|[1-9]\d*)$/.test(value)?Number(value):NaN;
}
function flagParam(params:URLSearchParams,key:string) {
  const value=params.get(key);
  return value===null||value==='0'?false:value==='1'?true:undefined;
}
function listParam(params:URLSearchParams,key:string) {
  return params.has(key)?params.get(key)!.split(','):[];
}

export function readExpeditionLink(search:string):{identity:RunIdentity;compatible:boolean}|null {
  try {
    if(search.length>4096)return null;
    const params=new URLSearchParams(search),legacy=params.has('expedition');
    // Tracking parameters are harmless; duplicate or mixed setup fields are
    // ambiguous and must not silently select a different challenge.
    if(['expedition',...SHORT_KEYS].some(key=>params.getAll(key).length>1))return null;
    if(legacy&&SHORT_KEYS.some(key=>params.has(key)))return null;
    if(!legacy&&!params.has('seed'))return null;
    const text=params.get('expedition');
    if(legacy&&(!text||text.length>1600))return null;
    const d=legacy?JSON.parse(text!):{
      v:1,seed:integerParam(params,'seed'),chapter:integerParam(params,'ch'),
      mode:params.get('mode'),rules:integerParam(params,'rules'),scoring:integerParam(params,'score'),
      survival:flagParam(params,'survival'),assisted:flagParam(params,'assisted'),
      challenges:listParam(params,'challenges'),methods:listParam(params,'methods'),
    };
    if(!d||typeof d!=='object'||Array.isArray(d))return null;
    if(d.v!==1||!Number.isSafeInteger(d.seed)||d.seed<0||d.seed>4294967295||!Number.isInteger(d.chapter)||d.chapter<1||d.chapter>9||!MODE_ORDER.includes(d.mode)||!Number.isSafeInteger(d.rules)||d.rules<1||!Number.isSafeInteger(d.scoring)||d.scoring<1||typeof d.survival!=='boolean'||typeof d.assisted!=='boolean'||!Array.isArray(d.challenges)||d.challenges.length>8||d.challenges.some((c:unknown)=>!CHALLENGE_IDS.includes(c as never))||new Set(d.challenges).size!==d.challenges.length)return null;
    if(d.methods!==undefined&&(!Array.isArray(d.methods)||d.methods.length>Object.keys(MEASUREMENT_METHODS).length||d.methods.some((m:unknown)=>typeof m!=='string'||!Object.hasOwn(MEASUREMENT_METHODS,m))||new Set(d.methods).size!==d.methods.length))return null;
    const identity:RunIdentity={seed:d.seed,chapter:d.chapter,mode:d.mode,rules:d.rules,scoring:d.scoring,survival:d.survival,challenges:[...d.challenges].sort(),assisted:d.assisted,practice:false,methods:[...(d.methods??[])].sort()};
    return {identity,compatible:d.rules===RULESET_VERSION&&d.scoring===SCORING_VERSION};
  } catch { return null; }
}
