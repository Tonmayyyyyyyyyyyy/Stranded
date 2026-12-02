import { expect,it } from 'vitest';
import { DEG } from '../src/engine/constants';
import { angleBetween } from '../src/engine/vec';
import { newAdventure,eclipseOffset } from '../src/game/adventures';
import { adventureCamera,TRAINING_STAR_RADIUS,TRAINING_MOON_RADIUS } from '../src/render/adventure';
it('keeps synthetic eclipse angular motion and disk radii on the same camera scale',()=>{
 expect((TRAINING_STAR_RADIUS+TRAINING_MOON_RADIUS)/DEG).toBeCloseTo(.52,12);
 for(const t of [70,100,150,200,230])for(const aim of [86.1,90,93.9])for(const elevation of [19.1,22,24.9]){
  const s={...newAdventure('eclipse-chase'),t,aim,elevation},g=adventureCamera(s,600,340),p=g.P.project(g.star)!;
  expect(angleBetween(g.star,g.moon)/DEG).toBeCloseTo(Math.abs(eclipseOffset(s)),10);
  expect(p.x).toBeGreaterThan(10);expect(p.x).toBeLessThan(590);expect(p.y).toBeGreaterThan(10);expect(p.y).toBeLessThan(330);
  expect(angleBetween(g.P.unproject(p.x,p.y),g.star)).toBeLessThan(1e-12);
 }
});
