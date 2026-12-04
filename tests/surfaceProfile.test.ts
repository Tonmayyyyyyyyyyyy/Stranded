import { expect, it } from 'vitest';
import { profileExaggeration } from '../src/render/surfaceProfile';
it('discloses terrain-profile distortion when zoom or viewport changes', () => {
  expect(profileExaggeration(30000, 1000, 800, 2500)).toBeCloseTo(3.84);
  expect(profileExaggeration(60000, 1000, 800, 2500)).toBeCloseTo(7.68);
  expect(profileExaggeration(30000, 500, 800, 2500)).toBeCloseTo(7.68);
});
