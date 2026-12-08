import { CREW, crewAwake, type Voice } from './narrativeState';
export const CREW_ORDER: Voice[] = ['vale','ada','tomas','june','echo'];
/** What each person does in the main game first; personality stays short and folded away. */
export const CREW_PROFILES: Record<Voice,{ introduction:string; does:string[]; needs:string; about:string; voice:string }> = {
 vale:{introduction:'“Toma Tabakova, commander. You measure, I plan the way home. When the numbers are ready, we choose the launch day together.”',
  does:['Keeps the plan: what the Sheet still needs and what to do next.','Runs the launch planner and the launch window.','Checks the orbit timings you record.'],
  needs:'Your Sheet values, and how sure you are of each one.',
  about:'Keeps a paper list of everyone aboard. Crosses off tasks, never names.',voice:'“Poyekhali. When the numbers agree.”'},
 ada:{introduction:'“Akeem Salifu, medic. I watch the air, the food and the crew in cryo. If life support drops, you hear it from me first.”',
  does:['Watches life support: oxygen, food and days left.','Looks after the crew in cryo and the pod repair.','Warns you about star flares.'],
  needs:'Keep an eye on the life support bar. Every day here costs supplies.',
  about:'Calm on purpose. Says what the gauge shows before saying what it might mean.',voice:'“We say what the gauge shows. Then we decide.”'},
 tomas:{introduction:'“Saquibus Chariarius, engineer. I built the pendulum rig. Time the swings well and you have this planet’s gravity.”',
  does:['Looks after the pendulum rig for measuring gravity.','Helps track moving lights, moons and transits.','Runs the plant and towing after you do each once yourself.'],
  needs:'Do a job once by hand. Then he can repeat it for you.',
  about:'Talks with his hands. Names each repair after whoever helped. Festina lente.',voice:'“Show me the awkward bit. Machines remember it.”'},
 june:{introduction:'“Freyr Hammer, geologist. Telescope, rover and rocks are mine. We find the blue planet, then we measure this one.”',
  does:['Helps you find and identify planets in the Observatory.','Guides rover drives for parallax and surveys.','Helps measure this planet’s size and mass, and samples deposits.'],
  needs:'Note where and when you measured. It changes the answer.',
  about:'Notices the small thing everyone walked past. Labels every sample with a number and a place.',voice:'“Ei, keep the odd result. It may be the right one.”'},
 echo:{introduction:'“ECHO, navigation computer. I keep the Sheet, do the maths from your measurements and explain any step. The measurements and choices are yours.”',
  does:['Keeps the Sheet and works out what follows from your values.','Explains formulas and checks your work when you ask.','Keeps logs and records.'],
  needs:'Measurements. It cannot calculate what nobody measured.',
  about:'Keeps every original reading next to any correction.',voice:'“Recorded. Original kept.”'},
};

/** Introductions happen only after an actual chapter-one landing, never over flight controls. */
export function shouldIntroduceCrew(s: import('./store').GameState) {
 return s.phase==='play' && s.screen==='hub' && s.chapter===1 && !!s.camp && !s.settings.freeRoam &&
  !s.tutorial.active && !s.schoolOpen && !s.schoolSession && !s.surface.task && !s.surface.manualDriving &&
  !s.roverOuting && !s.pendingLaunch && !s.crewWelcome.offered && !s.narrative.active;
}

export function crewDutyReadiness(s: import('./store').GameState, duty: import('./narrativeState').Duty) {
 const id = duty==='geology'?'june':'tomas';
 if(s.phase!=='play'||s.surface.task) return {ready:false,reason:'Finish the current trip first.'};
 if(!crewAwake(s,id)) return {ready:false,reason:`${CREW[id].name.split(' ')[0]} is in cryo.`};
 if(duty==='plant'&&!(s.surface.economy?.processed??0)) return {ready:false,reason:'Run the plant once yourself, then Saquibus can repeat it.'};
 if(duty==='tow'&&!(s.surface.tows??0)) return {ready:false,reason:'Tow once yourself, then Saquibus can repeat it.'};
 if(duty==='geology'&&!Object.keys(s.surface.surveyed??{}).length) return {ready:false,reason:'Sample a deposit once yourself, then Freyr can repeat the hauls.'};
 return {ready:true,reason:`Ready. ${CREW[id].name.split(' ')[0]} repeats it with the same supplies and limits.`};
}
