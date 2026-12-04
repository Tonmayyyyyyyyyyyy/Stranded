import { describe, expect, it } from 'vitest';
import { DEG } from '../src/engine/constants';
import { solarDiagramGeometry, solarNormalAtPointer } from '../src/render/solarDiagram';

describe('solar apparatus side-view geometry', () => {
  it('shows the same normal and incidence used by the power model', () => {
    const g = solarDiagramGeometry(50 * DEG, 7.9 * DEG);
    expect(g.planeRotation / DEG).toBeCloseTo(40);
    expect(g.incidence / DEG).toBeCloseTo(42.1);
    expect(g.intercepted).toBeCloseTo(Math.cos(42.1 * DEG));
    expect(g.normal.x * g.tangent.x + g.normal.y * g.tangent.y).toBeCloseTo(0);
    expect(Math.atan2(-g.star.y, g.star.x) / DEG).toBeCloseTo(7.9);
  });
  it('tracks normal to the incident ray, without generating power below horizon', () => {
    expect(solarDiagramGeometry(20 * DEG, 20 * DEG).intercepted).toBe(1);
    expect(solarDiagramGeometry(0, -2 * DEG).intercepted).toBe(0);
    expect(solarDiagramGeometry(Math.PI / 2, Math.PI / 2).planeRotation).toBe(0);
  });
  it('maps direct manipulation to the normal angle with bounded keyboard-equivalent range', () => {
    expect(solarNormalAtPointer(10, -10, 0, 0) / DEG).toBeCloseTo(45);
    expect(solarNormalAtPointer(10, 10, 0, 0)).toBe(0);
    expect(solarNormalAtPointer(-10, -10, 0, 0)).toBe(Math.PI / 2);
  });
});
