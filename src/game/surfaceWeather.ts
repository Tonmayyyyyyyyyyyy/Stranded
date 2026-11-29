import { DAY, DEG, HOUR } from '../engine/constants';
import { unitHash } from '../engine/rng';
import { starAltitude } from '../engine/sky';
import { coordinateAt } from '../engine/surfaceRegion';
import type { StarSystem } from '../engine/types';

export type LandEvent = 'frost' | 'dust' | 'rockfall' | 'boil-off';

export interface SurfaceEvent {
  id: string;
  kind: LandEvent;
  at: number;
  end: number;
  x: number;
  width: number;
}

export const SURFACE_EVENT_NAME: Record<LandEvent, string> = {
  frost: 'Frost forming', dust: 'Dust devil corridor', rockfall: 'Fresh rockfall', 'boil-off': 'Sunlit tank warming',
};

export function surfaceEvents(sys: StarSystem, camp: number, at: number, focus = camp) {
  const list: SurfaceEvent[] = [];
  const day = Math.floor(at / DAY);
  for (const d of [day - 1, day, day + 1]) {
    const sector = Math.round(focus / 20_000);
    const random = (salt: number) => unitHash(sys.seed, d, sector, salt);
    const t = d * DAY;
    const kinds: LandEvent[] = ['frost', 'dust', 'rockfall', 'boil-off'];
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i];
      const extent = kind === 'rockfall' ? 1700 : kind === 'dust' ? 3500 : 12_000;
      const x = sector * 20_000 + (random(220 + i) - .5) * 12_000;
      const chance = kind === 'frost' ? .65 : kind === 'boil-off' ? .23 : .42;
      if (random(230 + i) > chance) continue;
      const firstHour = Math.floor(random(210 + i) * 24);
      const site = coordinateAt(sys, camp, x);
      const start = [0, 6, 12, 18].map(offset => t + ((firstHour + offset) % 24) * HOUR).find(time => {
        const sun = starAltitude(sys, time, site);
        return kind === 'frost' ? sun <= -2 * DEG : kind === 'boil-off' ? sun >= 20 * DEG : kind === 'dust' ? sun >= 0 : true;
      });
      if (start === undefined) continue;
      const end = start + (kind === 'rockfall' ? DAY : 3 * HOUR);
      if (end <= at) continue;
      list.push({ id: `${kind}:${sector}:${d}`, kind, at: start, end, x, width: extent });
    }
  }
  return list.sort((a,b) => a.at - b.at);
}

export const eventActive = (event: SurfaceEvent, at: number, x: number) =>
  event.at <= at && event.end > at && Math.abs(event.x - x) <= event.width;
