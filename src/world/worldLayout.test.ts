import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  PORTAL,
  SITE_H,
  WORLD_SUN_DIR,
  buildCameraKeys,
  portalLocalToWorld,
  riverCenterX,
  terrainHeightAt,
  waterYAt,
} from './worldLayout';

const slopeAt = (x: number, z: number) =>
  Math.abs(terrainHeightAt(x + 1, z) - terrainHeightAt(x - 1, z)) +
  Math.abs(terrainHeightAt(x, z + 1) - terrainHeightAt(x, z - 1));

describe('world terrain', () => {
  it('is perfectly flat on the portal site', () => {
    for (const [x, z] of [
      [0, 0],
      [10, 10],
      [-14, 8],
      [0, 20],
      [0, -20],
    ]) {
      expect(terrainHeightAt(x, z)).toBeCloseTo(SITE_H, 6);
    }
  });

  it('rises into valley walls and a northern rim', () => {
    expect(terrainHeightAt(120, -40)).toBeGreaterThan(8);
    expect(terrainHeightAt(0, -320)).toBeGreaterThan(14);
    expect(terrainHeightAt(0, -300)).toBeGreaterThan(terrainHeightAt(0, -60) + 8);
  });

  it('keeps the walkway south of the portal approachable (no cliffs)', () => {
    for (let z = 8; z <= 64; z += 4) {
      expect(slopeAt(0, z)).toBeLessThan(1.2);
    }
  });

  it('carves a river channel below its water line beyond the portal', () => {
    for (const z of [-60, -120, -200]) {
      // Channel bed below the water surface, banks above it (containment).
      expect(terrainHeightAt(riverCenterX(z), z)).toBeLessThan(waterYAt(z));
      expect(terrainHeightAt(riverCenterX(z) + 9, z)).toBeGreaterThan(waterYAt(z));
      expect(terrainHeightAt(riverCenterX(z) - 9, z)).toBeGreaterThan(waterYAt(z));
    }
  });

  it('is deterministic', () => {
    expect(terrainHeightAt(23.4, -77.7)).toBe(terrainHeightAt(23.4, -77.7));
  });
});

describe('portal transform', () => {
  it('places the passage centre on the site datum', () => {
    const c = portalLocalToWorld(0, 0, 0);
    expect(c.y).toBeCloseTo(SITE_H, 6);
    expect(Math.hypot(c.x, c.z)).toBeCloseTo(0, 6);
  });

  it('keeps the monumental proportions (M02 sculpted silhouette)', () => {
    expect(PORTAL.finTop).toBeGreaterThan(40);
    expect(PORTAL.lintelTop).toBeGreaterThan(30);
    expect(PORTAL.depth).toBeGreaterThanOrEqual(6);
    expect(PORTAL.openingHalfWidth * 2).toBeGreaterThanOrEqual(16);
    expect(PORTAL.leftTop).toBeGreaterThan(PORTAL.rightTop + 6);
    // Blade tip cantilevers well beyond the opening's east edge.
    expect(PORTAL.bladeTipX - PORTAL.openingHalfWidth).toBeGreaterThan(14);
  });
});

describe('sun/sky', () => {
  it('has a unit sun direction', () => {
    expect(WORLD_SUN_DIR.length()).toBeCloseTo(1, 5);
  });
});

describe('camera choreography', () => {
  it.each([false, true])('mobile=%s: starts south, passes through the portal, ends in the valley', (isMobile) => {
    const { pos, look } = buildCameraKeys(isMobile);
    const at = (curve: THREE.CatmullRomCurve3, t: number) => curve.getPointAt(t);
    const p0 = at(pos, 0);
    const pEnd = at(pos, 1);
    expect(p0.z).toBeGreaterThan(38);
    expect(pEnd.z).toBeLessThan(-50);

    // Mid-journey the camera is inside the passage: near the portal axis
    // and between the front (z=+3.5 local) and back (local z=−3.5) faces.
    // Sample point follows the M05 pacing (crossing u≈0.50–0.60 desktop,
    // 0.46–0.57 mobile by arc length); assertions unchanged.
    const mid = at(pos, isMobile ? 0.51 : 0.55);
    const local = mid.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -PORTAL.rotY);
    expect(Math.abs(local.x)).toBeLessThan(6);
    expect(local.z).toBeGreaterThan(-8);
    expect(local.z).toBeLessThan(8);
    expect(mid.y).toBeGreaterThan(SITE_H + 1);
    expect(mid.y).toBeLessThan(SITE_H + 6);

    // Eye heights stay believable (1.5–12 m above the ground).
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const p = at(pos, t);
      const above = p.y - terrainHeightAt(p.x, p.z);
      expect(above).toBeGreaterThan(0.5);
      expect(above).toBeLessThan(13);
    }

    // Look targets release into the valley by the end.
    const endLook = at(look, 1);
    expect(endLook.z).toBeLessThan(-150);
  });

  it('dense-samples the whole path: threads the passage and never faces backwards', () => {
    const { pos, look } = buildCameraKeys(false);
    const back = new THREE.Vector3(0, 1, 0);
    let inPassage = 0;
    for (let s = 0; s <= 200; s++) {
      const u = s / 200;
      const p = pos.getPointAt(u);
      const l = look.getPointAt(u);
      // Always travelling/looking generally north (−z).
      const view = l.clone().sub(p);
      expect(view.z).toBeLessThan(0);
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      // Inside the portal slab (|local z| ≤ depth/2): must be within the
      // opening with margin, at passage head height.
      const local = p.clone().applyAxisAngle(back, -PORTAL.rotY);
      local.y -= SITE_H;
      if (Math.abs(local.z) <= PORTAL.depth / 2) {
        inPassage++;
        expect(Math.abs(local.x)).toBeLessThan(PORTAL.openingHalfWidth - 1);
        expect(local.y).toBeGreaterThan(1);
        expect(local.y).toBeLessThan(10);
      }
      // Never beneath the terrain surface.
      expect(p.y).toBeGreaterThan(terrainHeightAt(p.x, p.z) - 0.01);
    }
    expect(inPassage).toBeGreaterThan(3);
  });

  it('has no NaN keys', () => {
    const { pos, look } = buildCameraKeys(false);
    for (const t of [0, 0.3, 0.5, 0.7, 1]) {
      pos.getPointAt(t).toArray().forEach((v) => expect(Number.isFinite(v)).toBe(true));
      look.getPointAt(t).toArray().forEach((v) => expect(Number.isFinite(v)).toBe(true));
    }
  });
});
