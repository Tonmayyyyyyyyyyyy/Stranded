import type { CSSProperties } from 'react';

/** One technical symbol family; labels remain text in the surrounding control. */
const paths = {
  camp: 'M3 20h18M5 20V10l7-7 7 7v10M9 20v-7h6v7M12 3v5',
  crew: 'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 21v-3a7 7 0 0 1 14 0v3M3 9a2 2 0 0 0 0 4m18-4a2 2 0 0 1 0 4',
  telescope: 'm4 8 12-5 3 7-12 5-3-7Zm6 6-3 7m3-7 6 7m-6-7 2-1m5-8 3-1 3 7-3 1',
  sheet: 'M6 3h9l4 4v14H6V3Zm9 0v5h4M9 12h7M9 16h7',
  launch: 'M9 16c-2-4-1-9 3-13 4 4 5 9 3 13H9Zm0-5-5 6v3l5-2m6-7 5 6v3l-5-2m-5 2-1 3m4-3 1 3M10 9h4',
  book: 'M12 5C8 2 4 3 2 4v16c3-2 7-2 10 0m0-15c4-3 8-2 10-1v16c-3-2-7-2-10 0V5ZM5 8h3m8 0h3M5 12h3m8 0h3',
  map: 'm2 5 6-2 8 3 6-2v16l-6 2-8-3-6 2V5Zm6-2v16m8-13v16',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  flare: 'm12 2-3 7-6-1 5 5-4 7 8-4 5 5-1-8 6-4-8-1-2-6Z',
  rover: 'M3 11h15l3 5H2l1-5Zm3 5a3 3 0 1 1-1 0m12 0a3 3 0 1 1-1 0M9 11V6h5m0 5V6m0 0 3-3M4 9h3',
  pendulum: 'M3 3h18M12 3v12m3 3a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 6v4m12-4v4',
  solar: 'm4 5 14-2 4 12-17 2L4 5Zm3 4 13-2M5 13l16-2M9 4l1 12m5-13 2 12m-4 2v4m-4 0h8',
  hill: 'm2 21 8-16 5 9 3-5 4 12H2Zm5-10 3 2 3-3m3 3 2 2 2-1',
  probe: 'M9 9h6v6H9V9Zm-6-5 5 3-3 5-5-3 3-5Zm18 8 3 3-3 6-5-3 5-6ZM7 7l2 2m6 6 2 2m0-14a4 4 0 0 1 4 4m-6-2a2 2 0 0 1 4 2',
  workshop: 'M15 3a6 6 0 0 0-7 8l-6 6a3 3 0 0 0 5 5l6-6a6 6 0 0 0 8-7l-4 4-5-5 3-5Z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  left: 'm15 4-8 8 8 8', right: 'm9 4 8 8-8 8',
  pause: 'M8 4v16M16 4v16', play: 'm7 3 14 9-14 9V3Z',
  target: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v6m0 10v6M1 12h6m10 0h6',
  settings: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  check: 'm4 12 5 5L20 6', photo: 'M3 6h4l2-3h6l2 3h4v15H3V6Zm13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5-4-2 6-6 2 2-6 6-2Z',
  back: 'm10 5-7 7 7 7M3 12h18', warning: 'm12 2 10 19H2L12 2Zm0 6v6m0 3v1',
  fuel: 'M4 3h10v18H4V3Zm0 8h10m2-8 4 4v11a2 2 0 0 1-4 0v-4h-2',
  close: 'm5 5 14 14M19 5 5 19', info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v6m0-10v1',
  lock: 'M5 10h14v12H5V10Zm3 0V6a4 4 0 0 1 8 0v4m-4 5v3',
  food: 'M3 11h18a9 9 0 0 1-18 0Zm2 11h14M8 2v5m4-6v6m4-5v5',
  power: 'm13 1-9 13h7l-1 9 10-14h-7l0-8Z',
  layers: 'm12 2 10 6-10 6L2 8l10-6ZM2 12l10 6 10-6M2 16l10 6 10-6',
} as const;

export type IconName = keyof typeof paths;
export function Icon({ name, size = 20, className = '', style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  return <svg className={`technical-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={style}><path d={paths[name]} /></svg>;
}
