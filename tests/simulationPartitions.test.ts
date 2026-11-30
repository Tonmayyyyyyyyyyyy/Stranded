import { expect, it } from 'vitest';
import { HOUR } from '../src/engine/constants';
import { generateSystem } from '../src/engine/system';
import { advanceEconomy, economyFor } from '../src/game/economy';
import { useGame, type GameState } from '../src/game/store';

it('preserves resource outcomes across aligned time partitions and a JSON reload', () => {
 const old=useGame.getState();
 try {
  for (const difficulty of ['stargazer','cadet','navigator','astronomer','legend'] as const) for(const seed of [3,17,316]) {
   const sys=generateSystem(seed,difficulty,1);
   useGame.getState().newGame(seed,{...old.settings,difficulty,survival:false,freeRoam:true,sound:false},1);
   const start=useGame.getState();
   const initial={...start,phase:'play' as const,surface:{...start.surface,economy:economyFor(start,0)}};
   const advance=(s:GameState,t:number)=>({...s,...advanceEconomy(s,sys,t,true)});
   const whole=advance(initial,48*HOUR);
   let split:GameState=initial;
   for(let i=1;i<=48;i++) {
    split=advance(split,i*HOUR);
    if(i===24)split=JSON.parse(JSON.stringify(split));
   }
   const a=whole.surface.economy!,b=split.surface.economy!;
   for(const key of ['bank','water','hydrogen','oxygen','binWater','sealedWater'] as const) {
    expect(b[key]??0,`${difficulty}/${seed}/${key}`).toBeCloseTo(a[key]??0,5);
    expect(b[key]??0).toBeGreaterThanOrEqual(0);
   }
  }
 } finally {useGame.setState(old);}
});
