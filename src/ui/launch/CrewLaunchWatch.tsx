import type { PlannedTransfer } from '../../engine/planner';
import type { CruiseSupplies } from '../../game/travelSupplies';
import { useGame } from '../../game/store';
import { crewAwake } from '../../game/narrativeState';
import { CrewPortrait } from '../common/CrewPortrait';

export function CrewLaunchWatch({plan,budget,supplies}:{plan:PlannedTransfer|null;budget:number;supplies:CruiseSupplies|null}) {
  const s=useGame();
  if(s.tutorial.active||s.settings.freeRoam||!plan) return null;
  const margin=budget-plan.total;
  return <details className="panel panel-pad"><summary>Crew departure review</summary>
    {crewAwake(s,'vale')&&<div className="crew-outcome"><CrewPortrait who="vale" size={44}/><div><b>Toma Tabakova</b><p>{s.narrative.choices.report==='quiet'?'I’ve read your report. We can sit with the plan without a speech.':s.narrative.choices.report==='plain'?'Your short version is on the command board. Let’s keep the remaining limits beside it.':'Show the limits beside the route. The model gives us a decision, not a guarantee.'}</p></div></div>}
    {crewAwake(s,'tomas')&&<div className="crew-outcome"><CrewPortrait who="tomas" size={44}/><div><b>Saquibus Chariarius</b><p>{plan.plan.flyby?'The turn borrows orbital energy from the giant. The encounter and exit both need to work.':'A direct flight. Fewer encounter stages, with the cost shown in your model.'} The modeled margin is {margin.toFixed(0)} m/s. {margin<0?'We need another route or a revised, supported model.':'Keep a reserve for differences between the model and the flight.'}</p></div></div>}
    {crewAwake(s,'ada')&&supplies&&<div className="crew-outcome"><CrewPortrait who="ada" size={44}/><div><b>Akeem Salifu</b><p>The selected coast needs {supplies.needs.toFixed(1)} days. After the planned wait, we expect {supplies.air.toFixed(1)} days of ship air{supplies.food===undefined?'':` and ${supplies.food.toFixed(1)} days of food`}. The pod is {s.narrative.pod==='sealed'?'on its replaced seal':s.narrative.pod==='braced'?'on the brace with closer watches':'on the monitoring schedule'}. These are separate limits.</p></div></div>}
    {crewAwake(s,'june')&&<p className="muted">Freyr has packed the sample locations with the specimens. “An interesting rock without its place is half a story.”</p>}
  </details>;
}
