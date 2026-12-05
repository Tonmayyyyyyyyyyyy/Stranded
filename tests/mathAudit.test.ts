import { describe,expect,it } from 'vitest';
import { ascentEscaped,ascentParameters,ascentStart,inOrbit } from '../src/engine/ascent';
import { lambert,propagate } from '../src/engine/orbits';
import { dot,norm,sub,type Vec3 } from '../src/engine/vec';
import { radiusFromAngle } from '../src/game/micrometer';
import { flyFlyby,planFlyby } from '../src/engine/flyby';
import { moonSwingFit,sineFit } from '../src/game/fits';
import { tension } from '../src/engine/scoring';

describe('independent mathematical audit regressions',()=>{
  it('matches analytic hyperbolic anomalies, including long coasts and negative time',()=>{
    // mu=1, a=-1, e=2; periapsis=1. These equations do not use the universal-variable solver.
    for(const H of [-10,-4,-1,.1,1,4,10]) {
      const t=2*Math.sinh(H)-H,denom=2*Math.cosh(H)-1;
      const r:Vec3=[2-Math.cosh(H),Math.sqrt(3)*Math.sinh(H),0];
      const v:Vec3=[-Math.sinh(H)/denom,Math.sqrt(3)*Math.cosh(H)/denom,0];
      const [actual,velocity]=propagate([1,0,0],[0,Math.sqrt(3),0],t,1);
      expect(norm(sub(actual,r))/norm(r)).toBeLessThan(1e-10);
      expect(norm(sub(velocity,v))).toBeLessThan(1e-10);
    }
  });
  it('matches an analytic elliptic anomaly over multiple revolutions',()=>{
    for(const E of [-15,-1,1,4,20]) {
      const e=.3,t=E-e*Math.sin(E),denom=1-e*Math.cos(E);
      const [r,v]=propagate([1-e,0,0],[0,Math.sqrt((1+e)/(1-e)),0],t,1);
      expect(norm(sub(r,[Math.cos(E)-e,Math.sqrt(1-e*e)*Math.sin(E),0]))).toBeLessThan(1e-10);
      expect(norm(sub(v,[-Math.sin(E)/denom,Math.sqrt(1-e*e)*Math.cos(E)/denom,0]))).toBeLessThan(1e-10);
    }
  });
  it('preserves energy and reversibility across elliptic, near-parabolic and fast escape states',()=>{
    for(const tangent of [.1,.5,1,1.41421356237,1.5,2,3,5])for(const radial of [-.8,0,.8])for(const dt of [.1,1,10,30,100]) {
      const r:Vec3=[1,0,0],v:Vec3=[radial,tangent,0],initial=dot(v,v)/2-1;
      const [position,velocity]=propagate(r,v,dt,1),[back]=propagate(position,velocity,-dt,1);
      expect(Math.abs(dot(velocity,velocity)/2-1/norm(position)-initial)/Math.max(1,Math.abs(initial))).toBeLessThan(1e-8);
      expect(norm(sub(back,r))).toBeLessThan(1e-6);
    }
  });
  it('closes near-opposite Lambert transfers at the requested endpoint, on both sides of 180 degrees',()=>{
    for(const offset of [-.0019,-.0015,-.0005,0,.0005,.0015,.0019]) {
      const angle=Math.PI+offset,target:Vec3=[1.5*Math.cos(angle),1.5*Math.sin(angle),0];
      const solution=lambert([1,0,0],target,4.2,1)!;expect(solution).not.toBeNull();
      const [arrival,velocity]=propagate([1,0,0],solution[0],4.2,1);
      expect(norm(sub(arrival,target))).toBeLessThan(1e-9);
      expect(norm(sub(velocity,solution[1]))).toBeLessThan(1e-10);
    }
  });
  it('uses the sphere tangent triangle, rather than the flat-disk plane',()=>{
    // sin(30 degrees)=1/2: a unit-radius sphere at centre-distance 2 spans 60 degrees.
    const angle=Math.PI/3,result=radiusFromAngle(2,0,angle,.001)!;
    expect(result.radius).toBeCloseTo(1,13);
    expect(result.sigmaAngle).toBeCloseTo(Math.sqrt(3)/2*.001,13);
  });
  it('does not manufacture escape energy after a powered flyby binds the ship',()=>{
    const planned=planFlyby([1,0,0],[.5,.5,0],1,1);
    const unpowered=flyFlyby([1,0,0],1,{...planned,dv:0,extraTurn:0})!;
    expect(norm(unpowered)).toBeCloseTo(1,12);
    // At periapsis=1, v_in=sqrt(3). After -1 m/s, v_out<sqrt(2): bound.
    expect(flyFlyby([1,0,0],1,{...planned,rp:1,dv:-1})).toBeNull();
  });
  it('separates an outgoing escape from a bound parking orbit',()=>{
    const p=ascentParameters({R:6e6,mu:4e14},false),r=p.R+200000;
    const circular={...ascentStart(p),r,vt:Math.sqrt(p.mu/r)};
    const escape={...circular,vt:Math.sqrt(3*p.mu/r),vr:100};
    expect(inOrbit(p,circular)).toBe(true);expect(ascentEscaped(p,circular)).toBe(false);
    expect(inOrbit(p,escape)).toBe(false);expect(ascentEscaped(p,escape)).toBe(true);
  });
  it('does not report unidentifiable sine fits or refine outside the requested physical bounds',()=>{
    const t=Array.from({length:100},(_,i)=>i*.02),y=t.map(x=>Math.sin(2*Math.PI*x/.399));
    const fit=sineFit(t,y,.4,1)!;expect(fit).not.toBeNull();expect(fit.period).toBeGreaterThanOrEqual(.4);expect(fit.period).toBeLessThanOrEqual(1);
    expect(sineFit(t,t.map(()=>4),.4,1)).toBeNull();
    const changing=moonSwingFit(t,y,.4,1,()=>0)!;
    expect(changing.period).toBeGreaterThanOrEqual(.4);expect(changing.period).toBeLessThanOrEqual(1);
  });
  it('handles identical exact estimates and overflow-resistant combined uncertainties',()=>{
    expect(tension(3,0,3,0)).toBe(0);expect(tension(3,0,4,0)).toBe(Infinity);
    expect(tension(0,1e200,1e200,1e200)).toBeCloseTo(1/Math.SQRT2,13);
  });
});
