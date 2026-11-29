import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/engine/constants';
import { estimateIce, sampleIce, waterFraction } from '../src/engine/iceProspecting';
import { makeTerrain } from '../src/engine/descent';
import { hopPads, regionalHop } from '../src/engine/regionalHop';
import { roverStep } from '../src/engine/roverMotion';
import { clampSurface, LOCAL_LIMIT, REGIONAL_SITES, REGION_WIDTH } from '../src/engine/surfaceRegion';
import { starAltitude } from '../src/engine/sky';
import { generateSystem } from '../src/engine/system';
import { clock } from '../src/game/clock';
import { advanceSurface, campDistances, depositsFor, findsFor, remainingIce, scanRoute, terrainFor } from '../src/game/surface';
import { finishSurfaceHop } from '../src/game/surfaceHop';
import { useGame } from '../src/game/store';
import { expeditionRoverSpeed, localRoverSpeed, plannedSurfaceTrip, remoteRoverTrip, roverRange } from '../src/game/surfaceTravel';
import { eventActive, surfaceEvents } from '../src/game/surfaceWeather';

const sys = generateSystem(316,'navigator',1);
const tr = terrainFor(sys);
function expedition() {
  useGame.getState().newGame(316,{ difficulty:'navigator', survival:true, formulas:true, freeRoam:true, sound:false });
  const sf = { ...useGame.getState().surface, hopTank:1600, roverBattery:120000 };
  useGame.setState({ phase:'play', screen:'map', camp:{ x:0,landing:'clean',...campDistances(tr,0) },surface:sf });
  return useGame.getState();
}

describe('regional surface exploration', () => {
  it('keeps the original landing basin while extending to terrain at both regional endpoints', () => {
    expect(REGION_WIDTH).toBe(1e6);
    expect(tr.height(5000)).toBe(makeTerrain(sys.seed,sys.hillHeight).height(5000));
    expect(findsFor(sys.seed).slice(0,6).every(find=>Math.abs(find.x)<LOCAL_LIMIT)).toBe(true);
    expect(REGIONAL_SITES.filter(site=>site.kind==='edge')).toHaveLength(2);
    expect(REGIONAL_SITES.some(site=>Math.abs(site.x)>300e3 && site.kind==='salvage')).toBe(true);
    expect(tr.height(-500000)).toBeGreaterThan(tr.height(-499800)+100);
    expect(tr.height(500000)).toBeLessThan(tr.height(499800)-100);
  });

  it('preserves the starter deposit, reveals a distant signature only along its route, and exhausts finite ice', () => {
    const s = expedition();
    const deposits = depositsFor(sys);
    const first = deposits[0];
    const distant = deposits[6];
    expect(deposits).toHaveLength(8);
    expect(Math.abs(first.x)).toBeLessThan(15e3);
    expect(scanRoute(s.surface,sys,0,3000).scanned ?? []).not.toContain(distant.id);
    expect(scanRoute(s.surface,sys,distant.x-2000,distant.x).scanned).toContain(distant.id);
    const task = { kind:'mine' as const, deposit:first.id, done:2 * HOUR };
    const surface = { ...s.surface, task,deposits:{[first.id]:first.loads-1} };
    const mined = advanceSurface({...s,surface},sys,0,3*HOUR).surface!;
    expect(mined.iceLoads).toBe(1);
    expect(mined.iceQueue?.[0].water).toBe(first.purity);
    expect(remainingIce(mined,first)).toBe(0);
    expect(advanceSurface({...s,surface:{...mined,task}},sys,0,3*HOUR).surface?.iceLoads).toBe(1);
  });

  it('estimates water fraction from the actual measured mass loss and retains uncertainty after repeated cores', () => {
    const deposit = depositsFor(sys)[0];
    const cores = [0,1,2].map(i=>sampleIce(deposit,sys.seed,i));
    expect(waterFraction({depth:.4,wetMass:250,dryMass:100})).toBe(.6);
    const estimate=estimateIce(cores)!;
    expect(estimate.fraction).toBeCloseTo(cores.reduce((mean,core)=>mean+waterFraction(core)/3,0));
    expect(estimate.fractionSigma).toBeGreaterThan(0);
    expect(estimate.depthSigma).toBeGreaterThan(0);
    expect(estimateIce([{depth:1,wetMass:100,dryMass:150}])).toBeNull();
  });

  it('uses one capacity across local and remote travel and schedules charging for a longer trip', () => {
    const s=expedition();
    const tired={...s,settings:{...s.settings,challenges:['rover' as const]}};
    expect(roverRange(tired)).toBe(roverRange(s)/2);
    expect(localRoverSpeed(tired)).toBe(localRoverSpeed(s)/2);
    expect(expeditionRoverSpeed(tired)).toBe(expeditionRoverSpeed(s)/2);
    const quote=remoteRoverTrip(tired,0,300e3);
    expect(quote.initialCharge).toBe(60e3);
    expect(quote.chargeSeconds).toBeGreaterThan(0);
    const arrival = quote.chargeSeconds + quote.driveSeconds;
    const road = advanceSurface({...tired, rover:{dist:300e3,target:300e3,departAt:0,arriveAt:arrival,trip:quote}},sys,arrival-30,arrival).surface!;
    expect(road.roverBattery).toBe(0);
  });

  it('charges more and takes longer for the ship cradle and moves camp coordinates on arrival', () => {
    const s=expedition();
    const from=0,to=4000;
    const habitat=plannedSurfaceTrip(s,sys.seed,tr,from,to,s.surface.roverBattery,true);
    const cradle=plannedSurfaceTrip(s,sys.seed,tr,from,to,s.surface.roverBattery,'cradle');
    expect(cradle.energy).toBeGreaterThan(habitat.energy);
    expect(cradle.driveSeconds).toBeGreaterThan(habitat.driveSeconds);
    const task={kind:'tow' as const, assembly:'habitat' as const,toX:to,trip:habitat,done:HOUR,
      trackers:{trackOn:true,moonTrackOn:false,trackGOn:false,sunCamOn:false}};
    const moved=advanceSurface({...s,surface:{...s.surface,task}},sys,0,HOUR);
    expect(moved.camp?.x).toBe(to);
    expect(moved.camp?.coordinate?.lat).toBeCloseTo(sys.site.lat+to/sys.home.radius);
    expect(moved.surface?.shipX).toBe(from);
    expect(moved.surface?.roverBattery).toBe(habitat.finalCharge);
    expect(moved.trackOn).toBe(true);
  });

  it('allows parked solar charging only while the relay is sunlit', () => {
    const s = expedition();
    const x = REGIONAL_SITES.find(site => site.id === 'east-relay')!.x;
    const site = { ...sys.site, lat: sys.site.lat + x / sys.home.radius };
    const times = Array.from({ length: 10 * 24 }, (_, i) => (i + .5) * HOUR);
    const midday = times.find(at => starAltitude(sys, at, site) > .3)!;
    const midnight = times.find(at => starAltitude(sys, at, site) < -.3)!;
    const parked = { ...s, surface: { ...s.surface, roverX: x, roverBattery: 10_000 } };
    expect(advanceSurface(parked, sys, midday - HOUR / 2, midday + HOUR / 2).surface?.roverBattery).toBe(15_500);
    expect(advanceSurface(parked, sys, midnight - HOUR / 2, midnight + HOUR / 2).surface).toBeUndefined();
  });

  it('clears deployed solar panels once when dust passes over the camp', () => {
    const s = expedition();
    const passing = Array.from({ length: 40 }, (_, day) => surfaceEvents(sys, 0, day * DAY)).flat()
      .find(event => event.kind === 'dust' && event.at >= HOUR && eventActive(event, event.at, 0))!;
    const prior = { ...s, survival: { ...s.survival, power: 50 } };
    const first = advanceSurface(prior, sys, passing.at - HOUR / 2, passing.at + HOUR / 2);
    expect(first.survival?.power).toBe(55);
    const repeat = advanceSurface({ ...prior, ...first }, sys, passing.at + HOUR / 2, passing.at + 1.5 * HOUR);
    expect(repeat.survival).toBeUndefined();
    expect(advanceSurface({ ...prior, phase: 'hop' }, sys, passing.at - HOUR / 2, passing.at + HOUR / 2).survival).toBeUndefined();
  });

  it('drives differently across materials and keeps the charge within the available budget', () => {
    const flat=makeTerrain(316,0);
    const smooth={...flat,height:()=>0};
    const state={x:10,v:0,battery:300,hitch:0,impacts:0,stress:0};
    const driver={gear:'high' as const,throttle:1,brake:false,assistance:true,trailer:false};
    const drive=(kind:'plain'|'sand'|'ice')=>Array.from({length:120}).reduce<typeof state>(
      st=>roverStep(st,driver,kind,smooth,9.8,4.1,.1),state);
    const plain=drive('plain'),sand=drive('sand'),ice=drive('ice');
    expect(plain.x).toBeGreaterThan(sand.x);
    expect(plain.x).toBeGreaterThan(ice.x);
    expect(sand.battery).toBeGreaterThanOrEqual(0);
    const stop=roverStep({...plain,battery:0},{...driver,brake:true},'plain',smooth,9.8,4.1,1);
    expect(stop.v).toBe(0);
    const winched=roverStep(state,{...driver,throttle:0,brake:true,winch:30},'plain',smooth,9.8,4.1,1);
    expect(winched.x).toBeGreaterThan(state.x);
    expect(winched.battery).toBeLessThan(state.battery);
  });

  it('calculates a feasible long coast and finds separated safe pad choices', () => {
    const options=hopPads(tr,0,clampSurface);
    expect(options.length).toBeGreaterThan(1);
    expect(options.every((x,i)=>options.every((y,j)=>i===j||Math.abs(x-y)>=120))).toBe(true);
    const coast=regionalHop(6.37e6,3.986e14,-850e3,1.1)!;
    expect(coast.apex).toBeGreaterThan(12000);
    expect(coast.points.at(-1)?.x).toBeCloseTo(-850e3,-1);
    expect(coast.points.at(-1)?.y).toBeCloseTo(0,-1);
    expect(coast.burn).toBeGreaterThan(coast.speed);
  });

  it('settles hop time and charges only the authorized tanks once', () => {
    const s=expedition();
    clock.t=1e4;
    useGame.setState({phase:'hop',surface:{...s.surface,hopTank:500},hop:{fromX:0,toX:1600,cost:600,budget:800,launchFuel:300}});
    const flown={end:1620,spent:610,seconds:120,manual:true,clean:true};
    finishSurfaceHop(sys,flown);
    expect(clock.t).toBe(1e4+120);
    expect(useGame.getState().penaltyDv-s.penaltyDv).toBe(110);
    expect(useGame.getState().surface.hopTank).toBe(0);
    expect(useGame.getState().surface.hopHistory?.[0].precision).toBe(20);
    finishSurfaceHop(sys,flown);
    expect(clock.t).toBe(1e4+120);
    expect(useGame.getState().surface.hopHistory).toHaveLength(1);
    expect(clock.t).toBeLessThan(DAY);
  });
});
