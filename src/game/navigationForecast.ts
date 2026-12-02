import type { Primaries } from '../engine/chain';
import { correctionCue, commandedBurn } from '../engine/cruiseCorrection';
import { fitNavigation, heading, rotatePlanar } from '../engine/cruiseNavigation';
import { planetPos } from '../engine/ephemeris';
import { launchCoastStart, simulateLaunch, type LaunchPlan } from '../engine/launch';
import type { StarSystem } from '../engine/types';
import { cruiseModel, echoSightings } from './cruiseNavigation';
import type { Outcome } from './store';

/** Same measured-sighting / fitted-state / commanded-burn policy as ECHO in
 * live cruise. Sampled truth creates observations only, never the correct burn.
 * Ascent execution is not included. */
export function navigationForecast(system:StarSystem, plan:LaunchPlan, sheet:Primaries) {
  if(plan.flyby)return simulateLaunch(system,plan);
  const coast=launchCoastStart(system,plan);
  const model=cruiseModel({plan,sheet,navigation:{coast,observations:[]}} as unknown as Outcome,system);
  if(!model)return null;
  const at=(coast.at+model.arrivalAt)/2;
  const observations=echoSightings(system,coast,model.arrivalAt,plan.tof);
  const fix=fitNavigation(model,observations,at),cue=correctionCue(model,fix);
  if(!cue)return null;
  const reserve=Math.max(0,system.fuelDv-simulateLaunch(system,plan,0).departCost);
  const burn=commandedBurn(cue.heading,Math.min(cue.dv,reserve));
  const angle=heading(planetPos(system.home,coast.at));
  return simulateLaunch(system,plan,Infinity,undefined,{...burn,vector:rotatePlanar(burn.vector,angle)},true);
}
