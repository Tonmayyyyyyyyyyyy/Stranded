import { AU, DAY, DEG, L_SUN, TAU } from './constants';
import { planetPos } from './ephemeris';
import { unitHash } from './rng';
import { eqToEcl, eclToEq, localFrame, observerPos, toHorizontal } from './sky';
import type { Site, StarSystem } from './types';
import { angleBetween, norm, scale, sub, type Vec3 } from './vec';

export interface ObservationSite extends Site {
  system: number;
  chapter: number;
  planet: 'home' | 'target';
  id: string;
}

export function siteLocation(sys: StarSystem, planet: ObservationSite['planet'], site: Site, id: string): ObservationSite {
  return { lat: site.lat, lon: site.lon, height: site.height, system: sys.seed, chapter: sys.chapter, planet, id };
}

/** The camp strip runs along the local meridian in the astronomical model. */
export function moveAlongMeridian(site: Site, distance: number, radius: number): Site {
  return { ...site, lat: Math.max(-89.9 * DEG, Math.min(89.9 * DEG, site.lat + distance / radius)), lon: site.lon };
}

export function destinationSystem(sys: StarSystem): StarSystem {
  return { ...sys,
    home: { ...sys.target, siderealDay: sys.features.real ? 86164.1 : DAY,
      rotPhase0: TAU * unitHash(sys.seed, 0x5bea), obliquity: (sys.features.real ? 23.44 : 14) * DEG },
    target: sys.home,
  };
}

export function destinationSite(sys: StarSystem, at: number, approach: Vec3, x: number, id: string): ObservationSite {
  const view = destinationSystem(sys);
  const eq = eclToEq(approach, view.home.obliquity);
  const angle = view.home.rotPhase0 + TAU * (at % view.home.siderealDay) / view.home.siderealDay;
  const lat = norm(eq) ? Math.asin(eq[2] / norm(eq)) : 0;
  const lon = Math.atan2(Math.sin(Math.atan2(eq[1], eq[0]) - angle), Math.cos(Math.atan2(eq[1], eq[0]) - angle));
  return siteLocation(sys, 'target', moveAlongMeridian({ lat, lon }, x, sys.target.radius), id);
}

export function skyAtDestination(sys: StarSystem, at: number, site: Site) {
  const view = destinationSystem(sys);
  const from = observerPos(view, at, site);
  const frame = localFrame(view, at, site);
  const star = scale(from, -1);
  const departed = planetPos(sys.home, at);
  const home = sub(departed, from);
  const phase = angleBetween(departed, home);
  const illuminated = (Math.sin(phase) + (Math.PI - phase) * Math.cos(phase)) / Math.PI;
  const albedo = sys.features.real ? .15 : .25;
  const contrast = albedo * Math.max(1e-8, illuminated) * (sys.home.radius / norm(departed)) ** 2 * (norm(star) / norm(home)) ** 2;
  const stellarMagnitude = -26.74 - 2.5 * Math.log10(sys.star.luminosity / L_SUN * (AU / norm(star)) ** 2);
  return { view, sun: toHorizontal(star, frame), home: toHorizontal(home, frame), starRadius: Math.asin(sys.star.radius / norm(star)),
    homeMagnitude: stellarMagnitude - 2.5 * Math.log10(contrast) };
}

export function celestialPoleAltitude(sys: StarSystem, at: number, site: Site) {
  return toHorizontal(eqToEcl([0, 0, 1], sys.home.obliquity), localFrame(sys, at, site)).alt;
}
