import { useState, type ReactNode } from 'react';
import { Modal } from '../common/widgets';

export interface FlightReading { label: string; value: ReactNode; tone?: string }

/** Critical values never scroll during steering. Full data opens with flight paused. */
export function FlightReadings({ values, pause, children, title = 'Flight data' }: {
  values: FlightReading[]; pause: () => void; children: ReactNode | ((close: () => void) => ReactNode); title?: string;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <section className="flight-primary-readouts panel" aria-label="Primary flight instruments" data-flight-reading>
      <dl>{values.map(({label,value,tone}) => <div key={label}><dt>{label}</dt><dd className={tone}>{value}</dd></div>)}</dl>
      <button className="btn small" onClick={() => {pause();setOpen(true);}}>{title}</button>
    </section>
    {open && <Modal onClose={() => setOpen(false)} label={title}><h2>{title} · flight paused</h2><dl className="kv">{values.map(({label,value,tone})=><div key={label} style={{display:'contents'}}><dt>{label}</dt><dd className={tone}>{value}</dd></div>)}</dl>{typeof children==='function'?children(()=>setOpen(false)):children}<button className="btn primary" onClick={() => setOpen(false)}>Back to paused flight</button></Modal>}
  </>;
}
