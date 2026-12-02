/** Playback changes wall-clock pacing, never the trajectory or thrust policy. */
export interface QuietDescent {
  requested: boolean; stage: string; height: number; vx: number; vy: number;
  tilt: number; spin: number; thrust: number; gravity: number; fuel: number;
  chute: string; throttle: number; steering: boolean; autonomous: boolean;
}
export function fullThrustBrakingHeight(vy:number,thrust:number,gravity:number) {
  const falling=Math.max(0,-vy),net=thrust-gravity;
  return net>0?falling*falling/(2*net):Infinity;
}
export function quietDescentRate(s:QuietDescent):1|4 {
  if(!s.requested||s.stage!=='descent'||s.autonomous||s.chute!=='open'||s.fuel<=0||s.throttle>0||s.steering||s.vy>=0||Math.abs(s.vx)>12||Math.abs(s.tilt)>.14||Math.abs(s.spin)>.08)return 1;
  if(![s.height,s.vx,s.vy,s.tilt,s.spin,s.thrust,s.gravity,s.fuel,s.throttle].every(Number.isFinite))return 1;
  const guard=Math.max(350,fullThrustBrakingHeight(s.vy,s.thrust,s.gravity)+Math.max(0,-s.vy)*12+80);
  return s.height>guard?4:1;
}
