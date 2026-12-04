import type { ReactNode } from 'react';
import { ViewLabel } from './ViewLabel';
import './scienceVisual.css';

/** Immediate manipulation first; method/uncertainty details stay in their tools. */
export function ScienceTask({ step, action, detail, state, children }: {
  step: string; action: string; detail?: string; state?: 'live' | 'recorded' | 'model' | 'forecast' | 'reconstructed'; children?: ReactNode;
}) {
  return <section className="science-task" aria-label="Current instrument task">
    <div className="science-task-top"><span className="meter-label">{step}</span>{state && <ViewLabel kind={state} />}</div>
    <b>{action}</b>{detail && <p>{detail}</p>}{children && <div className="science-task-actions">{children}</div>}
  </section>;
}
