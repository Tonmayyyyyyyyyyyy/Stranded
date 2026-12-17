import { useGame } from '../../game/store';
import { forecastsOn } from '../../game/cadetGuidance';

/** A one-time offer of the forecast exercises, shown after a value has been worked out. */
export function ForecastOffer({ what }: { what: string }) {
  const s = useGame();
  if (forecastsOn(s) || s.settings.forecastOffer === 'done') return null;
  const answer = (on: boolean) => s.set({ settings: { ...s.settings, forecasts: on, forecastOffer: 'done' } });
  return <div className="callout tip stack forecast-offer" role="status">
    <b>Want a small challenge?</b>
    <p style={{ margin: 0 }}>Now that you have {what}, you can try forecasting the next reading before you take it. It is optional and does not change your score.</p>
    <div className="row"><button className="btn small" onClick={() => answer(true)}>Try forecasts</button><button className="btn small ghost" onClick={() => answer(false)}>No thanks</button></div>
  </div>;
}
