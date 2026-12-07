import { useGame } from '../../game/store';
export function CampDiscovery() {
 const s=useGame();
 return <section className="missions camp-discovery panel panel-pad stack" aria-label="First field discovery">
  <div className="meter-label">Touchdown · your camp</div>
  <button className="btn primary" onClick={()=>s.go('pendulum')}>Begin first discovery</button>
  <h3>Your first discovery starts here</h3>
  <p>Meet your crew, look around camp, then take Saquibus’s field notes to the pendulum. Measure this world’s gravity before building the model for your journey home.</p>
  <div className="row"><button className="btn small" onClick={()=>window.dispatchEvent(new Event('stranded-meet-crew'))}>Meet the crew</button><button className="btn small ghost" onClick={()=>s.set({journeyDiscovery:false})}>I’ll choose my own route</button></div>
 </section>;
}
