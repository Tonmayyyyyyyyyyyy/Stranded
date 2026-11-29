import { describe, expect, it } from 'vitest';
import { ARCSEC, DAY } from '../src/engine/constants';
import { LIGHT_YEAR } from '../src/engine/nearstars';
import { matchingPlaces, stellarEpochs } from '../src/game/stellarFix';

describe('stellar location evidence', () => {
  const at = 6 * DAY;
  it('treats scans from one day as one epoch and retains the clearest scan', () => {
    expect(stellarEpochs([
      { i: 0, at, v: 1, environment: { instrument: 'telescope', at, rawValue: 1, seeing: { factor: 2, frozen: false } } },
      { i: 0, at: at + 1, v: 2 },
      { i: 0, at: DAY, v: 3 },
      { i: 1, at, v: 4 },
      { i: 0, at: DAY * 3, v: NaN },
    ], 0).map(o => [o.t, o.v])).toEqual([[DAY, 3], [at + 1, 2]]);
  });

  it('requires one common orbit radius for the three stars', () => {
    const p = Math.atan(2e11 / (10 * LIGHT_YEAR));
    const ranges: [number, number][] = [[p * .95, p * 1.05], [p * .95, p * 1.05], [p * .95, p * 1.05]];
    const places = [{ label: 'shared', ly: [10, 10.2, 9.9] }, { label: 'inconsistent', ly: [8, 10, 12] }];
    expect(matchingPlaces(places, [1.5e11, 2.5e11], ranges).map(p => p.label)).toEqual(['shared']);
    const broad: [number, number][] = Array.from({ length: 3 }, () => [.1 * ARCSEC, 1 * ARCSEC]);
    expect(matchingPlaces(places, [1.5e11, 2.5e11], broad)).toHaveLength(2);
  });
});

import { stellarEvidence } from '../src/game/stellarFix';
import { generateSystem } from '../src/engine/system';
import { useGame } from '../src/game/store';
it('uses hand-entered stellar ranges only after the same six-epoch coverage gate',()=>{
 const sys=generateSystem(31,'navigator',8),base=useGame.getState();
 const own={value:.1*ARCSEC,sigma:.01*ARCSEC};
 const state={...base,settings:{...base.settings,challenges:['handFit' as const]},sheet:{P1:{value:100*DAY,sigma:DAY},pStarA:own,pStarB:own,pStarC:own},
 starPar:Array.from({length:18},(_,k)=>({i:Math.floor(k/6),at:(k%6)*12*DAY,v:(k%6)*20*ARCSEC}))};
 const evidence=stellarEvidence(state,sys);expect(evidence.stars.every(s=>s.fit?.parallax===own.value&&s.fit.sigma===own.sigma)).toBe(true);
 expect(stellarEvidence({...state,starPar:state.starPar.filter(o=>o.at<60*DAY)},sys).stars.every(s=>s.fit===null)).toBe(true);
 expect(stellarEvidence({...state,starPar:state.starPar.map(o=>({...o,at:o.at/2}))},sys).stars.every(s=>s.fit===null)).toBe(true);
 expect(stellarEvidence({...state,sheet:{...state.sheet,pStarA:{value:own.value,sigma:-1}}},sys).stars[0].fit).toBeNull();
});
