import type { GameState } from './store';
import { activeMission } from './missions';
import { scheduledEvents } from './scheduledEvents';
import { chapterOf } from './campaign';
import { PREDICTION_KINDS } from './predictions';
import { QUANTITY_INFO } from '../engine/chain';
import { sig, toDisplay } from './format';
import { DAY } from '../engine/constants';
import { ROVER_KWH_PER_EQUIVALENT_M } from '../engine/resourceFlows';

/** Only the saved player record. Never calls world generation or reads prediction truth. */
export function resumeRecap(s: GameState, at: number) {
  const phase = s.phase === 'title' ? s.resumePhase ?? 'play' : s.phase;
  const mission = activeMission(s), reading = s.readings.filter(r => r.kept).at(-1);
  const forecast = s.predictions.filter(p => !p.result && !p.missed).at(-1);
  const next = scheduledEvents(s, at)[0], plant = s.surface.economy;
  const finding = s.narrative.findings.filter(f => f.question.trim()).at(-1);
  const camera=s.rover.arriveAt>at?`Camera rover driving to ${(s.rover.target/1000).toFixed(0)} km · ${((s.rover.arriveAt-at)/DAY).toFixed(1)} days remaining`:s.rover.dist>0?`Camera rover deployed ${(s.rover.dist/1000).toFixed(0)} km from camp`:'';
  const north=s.northTrip.arriveAt>at?`Shadow rover driving · ${((s.northTrip.arriveAt-at)/DAY).toFixed(1)} days remaining`:s.northTrip.dist>0?`Shadow rover deployed ${s.northTrip.dist.toFixed(0)} km north`:'';
  return {
    title: s.firstDiscovery ? 'Your instrument practice' : s.settings.flightPractice ? 'Your flight practice' : s.settings.freeRoam ? 'Your Free Roam exploration' : chapterOf(s.chapter).title, day: at / DAY + 1,
    objective: s.firstDiscovery ? 'Continue your unscored measurement and prediction trial. Your previous expedition is preserved separately.' : phase !== 'play' ? `You were in ${phase}. Resume the saved scene when ready.` : mission?.short ?? 'Your working model is ready to review for the journey home.',
    reading: reading ? `${QUANTITY_INFO[reading.key].symbol}: ${sig(toDisplay(reading.key, reading.value), 5)} ${QUANTITY_INFO[reading.key].unit} · day ${(reading.at / DAY + 1).toFixed(2)}${reading.note ? ` · ${reading.note}` : ''}` : 'No kept instrument reading yet.',
    event: next ? `${next.label} · day ${(next.at / DAY + 1).toFixed(2)} · ${next.source}. ${next.id === 'plant-check' ? 'Estimate; changing power or inputs changes completion.' : 'Saved schedule, not an astronomical guarantee.'}` : 'No future operation has been scheduled.',
    forecast: forecast ? `${PREDICTION_KINDS[forecast.kind].title} Your saved estimate: ${sig(forecast.value, 5)} ± ${sig(forecast.sigma, 3)} ${PREDICTION_KINDS[forecast.kind].unit}. Still awaiting your comparison.` : undefined,
    rover: `${camera||north||(s.surface.manualDriving?'Manual regional drive in progress':s.surface.roverX === null ? 'At camp' : `${Math.round(s.surface.roverX)} m on the regional route`)} · ${(s.surface.roverBattery * ROVER_KWH_PER_EQUIVALENT_M).toFixed(2)} kWh drive reserve${s.surface.task ? ` · ${s.surface.task.kind} in progress` : ''}.`,
    plant: plant ? `${plant.order ? `${plant.order.target}: ${plant.order.produced.toFixed(1)} / ${plant.order.amount.toFixed(1)} kg` : 'No active production order'} · ${plant.bank.toFixed(1)} kWh battery · ${plant.water.toFixed(1)} kg liquid water · ${plant.oxygen.toFixed(1)} kg stored oxygen.` : 'The resource plant has not been commissioned in this save.',
    supplies: s.settings.freeRoam ? 'Free Roam · no expedition deadline.' : s.settings.survival?`Cabin reserves: ${s.survival.o2.toFixed(1)} days air · ${s.survival.food.toFixed(1)} days food. These are the saved gauges, not a forecast of the full journey.`:'Fixed expedition deadline mode. The live Life HUD shows the time remaining; stored survival inventory is inactive in this mode.',
    question: finding ? { observation: finding.observation, question: finding.question } : undefined,
  };
}
