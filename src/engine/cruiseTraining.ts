import { AU, DAY } from './constants';
import type { CoastStart } from './launch';
import type { CruiseBody, NavigationModel } from './cruiseNavigation';
import type { Vec3 } from './vec';

const mu = 1.3271244e20;
const speed = Math.sqrt(mu / AU);
const departure: CoastStart = { at: 0, position: [AU, 0, 0], velocity: [0, 1.1 * speed, 0] };

function positionAt(body: CruiseBody, at: number): Vec3 {
  const a = (body === 'home' ? 1 : 1.48) * AU;
  const phase = (body === 'home' ? 0 : 0.66) + Math.sqrt(mu / a ** 3) * at;
  return [a * Math.cos(phase), a * Math.sin(phase), 0];
}

export const trainingNavigationModel: NavigationModel = {
  departure, mu, positionAt, arrivalAt: 250 * DAY,
  radius: { home: { value: 6.4e6, sigma: 1e5 }, target: { value: 5.9e6, sigma: 590 } },
  positionSigma: 0.018 * AU, velocitySigma: .012 * speed,
};

export const trainingOpticalSource = {
  coast: { at: 0, position: [AU + 0.007 * AU, -0.002 * AU, 0], velocity: [77, departure.velocity[1] + 100, 0] } satisfies CoastStart,
  mu, positionAt, radii: { home: 6.4e6, target: 5.9e6 },
};

export const trainingWatches: { at: number; body: CruiseBody }[] = [
  { at: 25 * DAY, body: 'home' },
  { at: 25.1 * DAY, body: 'home' },
  { at: 105 * DAY, body: 'target' },
];
