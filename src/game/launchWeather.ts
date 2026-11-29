import { DAY, HOUR } from '../engine/constants';
import { unitHash } from '../engine/rng';
import { inStorm } from './survival';

export const WEATHER_INTERVAL = 3 * HOUR;
export const WIND_CAUTION = 18;

export function launchWind(seed: number, at: number, survival: boolean) {
  const slot = Math.floor(at / WEATHER_INTERVAL);
  const fraction = at / WEATHER_INTERVAL - slot;
  const knot = (n: number) => {
    const storm = survival && inStorm(seed, Math.floor(n * WEATHER_INTERVAL / DAY));
    return (2 * unitHash(seed, n, 0x3147) - 1) * (storm ? 36 : 13);
  };
  const t = fraction * fraction * (3 - 2 * fraction);
  return knot(slot) * (1 - t) + knot(slot + 1) * t;
}

export function launchForecast(seed: number, at: number, survival: boolean) {
  const next = (Math.floor(at / WEATHER_INTERVAL) + 1) * WEATHER_INTERVAL;
  const wind = launchWind(seed, at, survival);
  const uncertainty = survival && inStorm(seed, Math.floor(at / DAY)) ? 11 : 6;
  const estimate = launchWind(seed, next, survival) + (2 * unitHash(seed, Math.floor(next / WEATHER_INTERVAL), 0xab5) - 1) * uncertainty;
  return { wind, next, estimate, uncertainty };
}
