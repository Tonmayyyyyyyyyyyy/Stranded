import { useState } from 'react';
import { DEG } from '../../../engine/constants';
import { CO2_KWH_PER_KG_O2, electrolysis, fuelCell, marsOxygen, methaneDemonstration, SPLIT_KWH_PER_KG } from '../../../engine/resourceFlows';
import { fmt } from '../../../game/format';
import { useLessonArtifact } from '../lessonArtifact';

function Dial({ name, value, max, step = 1, change, unit }: { name: string; value: number; max: number; step?: number; change: (v: number) => void; unit: string }) {
  return <label className="field">{name} · {fmt(value, step < 1 ? 1 : 0)} {unit}
    <input aria-label={name} type="range" className="resource-slider" min="0" max={max} step={step} value={value} onChange={e => change(e.target.valueAsNumber)} />
  </label>;
}

export function EnergyLoopsLesson() {
  const [angle, setAngle] = useState(8);
  const [water, setWater] = useState(0);
  const [load, setLoad] = useState(0);
  const sunlight = 7 * Math.cos((angle - 55) * DEG);
  const split = electrolysis(water, sunlight, 2, 2);
  const cell = fuelCell(split.hydrogen, split.oxygen, load, 1);
  const done = Math.abs(angle - 55) <= 7 && split.water >= .5 && cell.energy >= .5;
  useLessonArtifact(done ? { summary: [
    { label:'Electrolyser energy', value:`${fmt(split.energy,2)} kWh` },
    { label:'Rover energy returned', value:`${fmt(cell.energy,2)} kWh` },
    { label:'Recovered water', value:`${fmt(cell.water,2)} kg` },
  ] } : undefined);
  return <div className="stack">
    <h2>Power a rover from water and sunlight</h2>
    <p>The star stands at 55°. Aim the panel normal toward it. A kilowatt measures power. A kilowatt-hour measures the energy delivered in an hour at that rate.</p>
    <Dial name="Training panel elevation" unit="°" value={angle} max={90} change={setAngle} />
    <p>Array output over one hour · <b>{fmt(sunlight, 2)} kWh</b></p>
    <Dial name="Feed water to the electrolyser" unit="kg" value={water} max={1} step={.1} change={setWater} />
    <p>Splitting water uses {SPLIT_KWH_PER_KG} kWh per kg in this plant.</p>
    <div className="resource-chemistry">
      <div><b>Hydrogen</b><div>{fmt(split.hydrogen,3)} kg</div></div>
      <div><b>Oxygen</b><div>{fmt(split.oxygen,3)} kg</div></div>
    </div>
    <Dial name="Draw rover charge from the fuel cell" unit="kWh" value={load} max={2.5} step={.1} change={setLoad} />
    <p>Cell output {fmt(cell.energy,2)} kWh · heat {fmt(cell.heat,2)} kWh · water returned {fmt(cell.water,2)} kg.</p>
    <p role="status">{done ? 'The rover gained charge, and the cell returned water. Carry that water back to the plant. The energy spent splitting it exceeded the charge you recovered.' :
      'Aim within 7° of the star, split at least half a kilogram of water, then use the gases to deliver at least 0.5 kWh to the rover.'}</p>
  </div>;
}

export function MarsChemistryLesson() {
  const [power, setPower] = useState(0);
  const [intake, setIntake] = useState(0);
  const [hydrogen, setHydrogen] = useState(0);
  const oxygen = marsOxygen(power, 1);
  const methane = methaneDemonstration(intake, hydrogen, 3);
  const done = oxygen.oxygen >= .5 && methane.methane >= .30;
  useLessonArtifact(done ? { summary: [
    { label:'Mars oxygen recovered', value:`${fmt(oxygen.oxygen,2)} kg` },
    { label:'Separate methane experiment', value:`${fmt(methane.methane,2)} kg CH₄` },
  ] } : undefined);
  return <div className="stack">
    <h2>Make oxygen from Mars air</h2>
    <p>A MOXIE-style unit splits carbon dioxide. For every two CO₂ molecules, it makes one O₂ molecule and two carbon monoxide molecules. The plant keeps oxygen and vents the carbon monoxide outside.</p>
    <Dial name="Power Mars oxygen production" unit="kWh" value={power} max={CO2_KWH_PER_KG_O2} change={setPower} />
    <p>{fmt(oxygen.co2,2)} kg CO₂ consumed · {fmt(oxygen.oxygen,2)} kg oxygen collected · {fmt(oxygen.exhaust,2)} kg CO exhausted.</p>
    <h3>Separate methane experiment</h3>
    <p>The Sabatier reaction combines CO₂ with supplied hydrogen to make methane and water. This demonstration also budgets heat and pump power. Producing the hydrogen in the first place takes additional energy.</p>
    <Dial name="Meter carbon dioxide" unit="kg" value={intake} max={1} step={.1} change={setIntake} />
    <Dial name="Meter supplied hydrogen" unit="kg" value={hydrogen} max={.3} step={.05} change={setHydrogen} />
    <p>{fmt(methane.methane,2)} kg methane · {fmt(methane.water,2)} kg water. This second reaction stays in Flight School.</p>
    <p role="status">{done ? 'You made oxygen from the atmosphere and methane in a separate reaction that required hydrogen.' :
      'Collect at least 0.5 kg of oxygen, then feed both inputs to make at least 0.30 kg of methane.'}</p>
  </div>;
}
