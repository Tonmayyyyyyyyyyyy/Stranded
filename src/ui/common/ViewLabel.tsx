import type { ReactNode } from 'react';

const labels = { live: 'Live view', recorded: 'Recorded observation', model: 'Model', schematic: 'Schematic', replay: 'Replay', illustration: 'Illustration', reconstructed: 'Reconstruction', teaching: 'Teaching model', forecast: 'Forecast' } as const;
/** Identify what a picture represents without implying a finding is verified. */
export function ViewLabel({ kind, children, title }: { kind: keyof typeof labels; children?: ReactNode; title?: string }) {
  return <span className={`view-label view-label-${kind}`} title={title}><span className="view-label-mark" aria-hidden="true" />{children ?? labels[kind]}</span>;
}
