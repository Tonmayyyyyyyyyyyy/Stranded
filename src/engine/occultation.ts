import { diskVisibleFraction, lunarShadow } from './eclipse';
import { giantMoonPos, planetPos } from './ephemeris';
import { topocentric } from './sky';
import type { StarSystem } from './types';
import { angleBetween, norm, type Vec3 } from './vec';

/** Fraction of the moon's apparent disk visible past the planet's limb. */
export function moonLight(planet: Vec3, moon: Vec3, planetRadius: number, moonRadius: number) {
  if (norm(moon) <= norm(planet)) return 1;
  return diskVisibleFraction(angleBetween(planet, moon), planetRadius, moonRadius);
}

export function apparentMoonDisks(sys: StarSystem, at: number) {
  const planet = topocentric(sys, 'target', at, sys.site);
  const moon = topocentric(sys, 'moon', at, sys.site);
  const planetRadius = Math.asin(sys.target.radius / norm(planet));
  const moonRadius = Math.asin(sys.moon.radius / norm(moon));
  return { planet, moon, planetRadius, moonRadius, light: moonLight(planet, moon, planetRadius, moonRadius) };
}

/** A giant-moon offset cannot be measured through the giant or in total shadow. */
export function giantMoonUnobscured(sys: StarSystem, at: number) {
  const giant = sys.giant;
  if (!giant) return false;
  const planet = topocentric(sys, 'giant', at, sys.site), moon = topocentric(sys, 'giantMoon', at, sys.site);
  return moonLight(planet, moon, Math.asin(giant.radius / norm(planet)), Math.asin(giant.moon.radius / norm(moon))) === 1
    && lunarShadow(planetPos(giant, at), giantMoonPos(sys, at), sys.star.radius, giant.radius, giant.moon.radius) !== 'total';
}
