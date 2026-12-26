import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  FOREST_END_U,
  HEIGHTS_END_U,
  OPENING_END_U,
  PORTAL,
  SITE_H,
  VALLEY,
  VALLEY_END_U,
  WATER_END_U,
  WORLD_SUN_DIR,
  buildCameraKeys,
  buildForestCameraKeys,
  buildDestinationCameraKeys,
  buildHeightsCameraKeys,
  buildValleyCameraKeys,
  buildWaterCameraKeys,
  forestRouteYAt,
  greatWaterLevelAt,
  destinationRouteYAt,
  heightsRouteYAt,
  pathCenterX,
  portalLocalToWorld,
  riverCenterX,
  riverHalfWidthAt,
  terrainHeightAt,
  terrainSplatWeights,
  valleyLakeBandAt,
  waterRouteYAt,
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

  it('rises into valley walls and a northern headwall (M06)', () => {
    expect(terrainHeightAt(120, -40)).toBeGreaterThan(8);
    expect(terrainHeightAt(0, -320)).toBeGreaterThan(14);
    expect(terrainHeightAt(0, -300)).toBeGreaterThan(terrainHeightAt(0, -60) + 8);
    expect(terrainHeightAt(-60, -360)).toBeGreaterThan(18);
  });

  it('keeps the walkway south of the portal approachable (no cliffs)', () => {
    for (let z = 8; z <= 64; z += 4) {
      expect(slopeAt(0, z)).toBeLessThan(1.2);
    }
  });

  it('carves a river/lake channel below its water line beyond the portal', () => {
    // [z, bank offset]: the lake basin (M06) widens the shoreline, so
    // containment is checked outside the local water half-width.
    const cases: [number, number][] = [
      [-60, 9],
      [-120, 9],
      [-200, 16],
      [VALLEY.lakeCenterZ, 17],
      [-300, 9],
    ];
    for (const [z, bank] of cases) {
      // Channel bed below the water surface, banks above it (containment).
      expect(terrainHeightAt(riverCenterX(z), z)).toBeLessThan(waterYAt(z));
      expect(terrainHeightAt(riverCenterX(z) + bank, z)).toBeGreaterThan(waterYAt(z));
      expect(terrainHeightAt(riverCenterX(z) - bank, z)).toBeGreaterThan(waterYAt(z));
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

describe('the valley (M06)', () => {
  it('opens a lake basin whose shores rise above the water line', () => {
    expect(valleyLakeBandAt(VALLEY.lakeCenterZ)).toBeGreaterThan(0.95);
    expect(riverHalfWidthAt(VALLEY.lakeCenterZ)).toBeGreaterThan(11);
    const z = VALLEY.lakeCenterZ;
    const cx = riverCenterX(z);
    expect(terrainHeightAt(cx, z)).toBeLessThan(waterYAt(z));
    expect(terrainHeightAt(cx + 17, z)).toBeGreaterThan(waterYAt(z));
    expect(terrainHeightAt(cx - 17, z)).toBeGreaterThan(waterYAt(z));
  });

  it('lowers the forest gate in the headwall far below its shoulders', () => {
    const gate = terrainHeightAt(VALLEY.forestGateX, VALLEY.forestGateZ);
    expect(gate).toBeLessThan(terrainHeightAt(-70, -380) - 12);
    expect(gate).toBeLessThan(terrainHeightAt(115, -380) - 12);
  });

  it('keeps the trail on dry ground east of the water', () => {
    for (let z = -60; z >= -420; z -= 20) {
      const offset = Math.abs(pathCenterX(z) - riverCenterX(z));
      expect(offset).toBeGreaterThan(riverHalfWidthAt(z) + 1.5);
    }
  });

  it.each([false, true])(
    'mobile=%s: valley camera continues the opening seamlessly to the threshold',
    (isMobile) => {
      const opening = buildCameraKeys(isMobile);
      const valley = buildValleyCameraKeys(isMobile);
      // Chapter seam: identical position and gaze at the boundary.
      const oPos = opening.pos.getPointAt(1);
      const vPos = valley.pos.getPointAt(0);
      expect(vPos.x).toBeCloseTo(oPos.x, 6);
      expect(vPos.y).toBeCloseTo(oPos.y, 6);
      expect(vPos.z).toBeCloseTo(oPos.z, 6);
      const oLook = opening.look.getPointAt(1);
      const vLook = valley.look.getPointAt(0);
      expect(vLook.x).toBeCloseTo(oLook.x, 6);
      expect(vLook.y).toBeCloseTo(oLook.y, 6);
      expect(vLook.z).toBeCloseTo(oLook.z, 6);
      // Ends at the forest threshold, gazing through the gate notch.
      expect(valley.pos.getPointAt(1).z).toBeLessThan(-400);
      expect(valley.look.getPointAt(1).z).toBeLessThan(-550);
      expect(OPENING_END_U).toBeGreaterThan(0.12);
      expect(OPENING_END_U).toBeLessThan(0.22);
      expect(VALLEY_END_U).toBeGreaterThan(OPENING_END_U + 0.12);
      expect(VALLEY_END_U).toBeLessThan(0.45);
      // Dense check: always above terrain, always facing generally north.
      for (let sIdx = 0; sIdx <= 200; sIdx++) {
        const u = sIdx / 200;
        const p = valley.pos.getPointAt(u);
        const l = valley.look.getPointAt(u);
        expect(l.z - p.z).toBeLessThan(0);
        expect(p.y).toBeGreaterThan(terrainHeightAt(p.x, p.z) - 0.01);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      }
    },
  );
});

describe('the forest (M07)', () => {
  it('benches the route through the forest floor', () => {
    // On the route centreline the terrain sits on the bench profile.
    for (const z of [-470, -545, -620, -700]) {
      const x = pathCenterX(z);
      expect(Math.abs(terrainHeightAt(x, z) - forestRouteYAt(z))).toBeLessThan(1.6);
    }
    // The saddle bench is higher than the gate and clearing benches.
    expect(forestRouteYAt(-610)).toBeGreaterThan(forestRouteYAt(-470) + 2);
    expect(forestRouteYAt(-610)).toBeGreaterThan(forestRouteYAt(-720) + 2);
  });

  it('keeps the forest trail continuous through the gate bend', () => {
    let prev = pathCenterX(-430);
    for (let z = -440; z >= -740; z -= 10) {
      const x = pathCenterX(z);
      expect(Math.abs(x - prev)).toBeLessThan(6);
      prev = x;
    }
    expect(pathCenterX(-438)).toBeCloseTo(VALLEY.forestGateX, 0);
  });

  it.each([false, true])(
    'mobile=%s: forest camera continues the valley seamlessly to the high clearing',
    (isMobile) => {
      const valley = buildValleyCameraKeys(isMobile);
      const forest = buildForestCameraKeys(isMobile);
      const vPos = valley.pos.getPointAt(1);
      const fPos = forest.pos.getPointAt(0);
      expect(fPos.x).toBeCloseTo(vPos.x, 6);
      expect(fPos.y).toBeCloseTo(vPos.y, 6);
      expect(fPos.z).toBeCloseTo(vPos.z, 6);
      const vLook = valley.look.getPointAt(1);
      const fLook = forest.look.getPointAt(0);
      expect(fLook.x).toBeCloseTo(vLook.x, 6);
      expect(fLook.y).toBeCloseTo(vLook.y, 6);
      expect(fLook.z).toBeCloseTo(vLook.z, 6);
      // Ends deep in the forest, gazing through the ridge notch.
      expect(forest.pos.getPointAt(1).z).toBeLessThan(isMobile ? -660 : -700);
      expect(forest.look.getPointAt(1).z).toBeLessThan(-1000);
      for (let sIdx = 0; sIdx <= 200; sIdx++) {
        const u = sIdx / 200;
        const p = forest.pos.getPointAt(u);
        const l = forest.look.getPointAt(u);
        expect(l.z - p.z).toBeLessThan(0);
        expect(p.y).toBeGreaterThan(terrainHeightAt(p.x, p.z) - 0.01);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      }
    },
  );
});

describe('the water (M08)', () => {
  it('keeps chapter fractions ordered', () => {
    expect(OPENING_END_U).toBeGreaterThan(0);
    expect(VALLEY_END_U).toBeGreaterThan(OPENING_END_U);
    expect(FOREST_END_U).toBeGreaterThan(VALLEY_END_U);
    expect(WATER_END_U).toBeGreaterThan(FOREST_END_U);
    expect(HEIGHTS_END_U).toBeGreaterThan(WATER_END_U);
    expect(HEIGHTS_END_U).toBeLessThan(1);
  });

  it('benches the shoreline route above the great water', () => {
    for (const z of [-800, -950, -1100, -1250]) {
      const x = pathCenterX(z);
      expect(Math.abs(terrainHeightAt(x, z) - waterRouteYAt(z))).toBeLessThan(2.5);
      expect(terrainHeightAt(x, z)).toBeGreaterThan(greatWaterLevelAt(z) + 1);
    }
  });

  it('floods a deep basin with islands above the surface', () => {
    expect(terrainHeightAt(190, -1080)).toBeLessThan(greatWaterLevelAt(-1080) - 4);
    for (const [x, z] of [[10, -1020], [230, -1130], [150, -905]] as const) {
      expect(terrainHeightAt(x, z)).toBeGreaterThan(greatWaterLevelAt(z) + 3);
    }
  });

  it('keeps the shoreline trail continuous to the promontory', () => {
    let prev = pathCenterX(-740);
    for (let z = -750; z >= -1280; z -= 10) {
      const x = pathCenterX(z);
      expect(Math.abs(x - prev)).toBeLessThan(6);
      prev = x;
    }
  });

  it.each([false, true])(
    'mobile=%s: water camera continues the forest seamlessly to the overlook',
    (isMobile) => {
      const forest = buildForestCameraKeys(isMobile);
      const water = buildWaterCameraKeys(isMobile);
      const fPos = forest.pos.getPointAt(1);
      const wPos = water.pos.getPointAt(0);
      expect(wPos.x).toBeCloseTo(fPos.x, 6);
      expect(wPos.y).toBeCloseTo(fPos.y, 6);
      expect(wPos.z).toBeCloseTo(fPos.z, 6);
      const fLook = forest.look.getPointAt(1);
      const wLook = water.look.getPointAt(0);
      expect(wLook.x).toBeCloseTo(fLook.x, 6);
      expect(wLook.y).toBeCloseTo(fLook.y, 6);
      expect(wLook.z).toBeCloseTo(fLook.z, 6);
      // Ends on the promontory, gazing north across the water.
      expect(water.pos.getPointAt(1).z).toBeLessThan(-1200);
      expect(water.look.getPointAt(1).z).toBeLessThan(-1600);
      for (let sIdx = 0; sIdx <= 200; sIdx++) {
        const u = sIdx / 200;
        const p = water.pos.getPointAt(u);
        const l = water.look.getPointAt(u);
        expect(l.z - p.z).toBeLessThan(0);
        expect(p.y).toBeGreaterThan(terrainHeightAt(p.x, p.z) - 0.01);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      }
    },
  );
});

describe('the heights (M09)', () => {
  it('benches the switchback route high above the water', () => {
    for (const z of [-1400, -1600, -1800, -2000]) {
      const x = pathCenterX(z);
      expect(Math.abs(terrainHeightAt(x, z) - heightsRouteYAt(z))).toBeLessThan(3.2);
      expect(terrainHeightAt(x, z)).toBeGreaterThan(greatWaterLevelAt(z) + 15);
    }
    // The climb gains most of a hundred metres from the overlook.
    expect(heightsRouteYAt(-2000)).toBeGreaterThan(heightsRouteYAt(-1400) + 40);
  });

  it('raises the landmark shoulder and walls around the corridor', () => {
    expect(terrainHeightAt(235, -1810)).toBeGreaterThan(terrainHeightAt(235, -1450) + 20);
    const rx = pathCenterX(-1700);
    expect(terrainHeightAt(rx - 160, -1700)).toBeGreaterThan(terrainHeightAt(rx, -1700) + 40);
    expect(terrainHeightAt(rx + 160, -1700)).toBeGreaterThan(terrainHeightAt(rx, -1700) + 40);
  });

  it('notches the northern high wall at the pass', () => {
    expect(terrainHeightAt(140, -2300)).toBeLessThan(terrainHeightAt(-200, -2300) - 30);
    expect(terrainHeightAt(140, -2300)).toBeLessThan(terrainHeightAt(450, -2300) - 30);
  });

  it('keeps the switchback trail continuous to the high pass', () => {
    let prev = pathCenterX(-1300);
    for (let z = -1310; z >= -2140; z -= 10) {
      const x = pathCenterX(z);
      expect(Math.abs(x - prev)).toBeLessThan(7);
      prev = x;
    }
  });

  it.each([false, true])(
    'mobile=%s: heights camera continues the water seamlessly to the pass',
    (isMobile) => {
      const water = buildWaterCameraKeys(isMobile);
      const heights = buildHeightsCameraKeys(isMobile);
      const wPos = water.pos.getPointAt(1);
      const hPos = heights.pos.getPointAt(0);
      expect(hPos.x).toBeCloseTo(wPos.x, 6);
      expect(hPos.y).toBeCloseTo(wPos.y, 6);
      expect(hPos.z).toBeCloseTo(wPos.z, 6);
      const wLook = water.look.getPointAt(1);
      const hLook = heights.look.getPointAt(0);
      expect(hLook.x).toBeCloseTo(wLook.x, 6);
      expect(hLook.y).toBeCloseTo(wLook.y, 6);
      expect(hLook.z).toBeCloseTo(wLook.z, 6);
      // Ends at the high pass, gazing north toward the Destination.
      expect(heights.pos.getPointAt(1).z).toBeLessThan(-2000);
      expect(heights.look.getPointAt(1).z).toBeLessThan(-2400);
      for (let sIdx = 0; sIdx <= 200; sIdx++) {
        const u = sIdx / 200;
        const p = heights.pos.getPointAt(u);
        const l = heights.look.getPointAt(u);
        expect(l.z - p.z).toBeLessThan(0);
        expect(p.y).toBeGreaterThan(terrainHeightAt(p.x, p.z) - 0.01);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      }
    },
  );
});

describe('the destination (M10)', () => {
  it('benches the descent from the pass onto the shelf', () => {
    for (const z of [-2300, -2450, -2600]) {
      const x = pathCenterX(z);
      expect(Math.abs(terrainHeightAt(x, z) - destinationRouteYAt(z))).toBeLessThan(1.6);
    }
    // The shelf sits calmly below the pass bench.
    expect(destinationRouteYAt(-2500)).toBeLessThan(destinationRouteYAt(-2200));
  });

  it('presses a calm terrace shelf sheltered by the high walls', () => {
    const centre = terrainHeightAt(140, -2620);
    expect(Math.abs(terrainHeightAt(60, -2560) - centre)).toBeLessThan(6);
    // The amphitheatre rim and side walls rise well above the shelf
    // (the northern axis stays the low notch the vista looks through).
    expect(terrainHeightAt(-60, -3010)).toBeGreaterThan(centre + 30);
    expect(terrainHeightAt(340, -3010)).toBeGreaterThan(centre + 30);
    expect(terrainHeightAt(-160, -2620)).toBeGreaterThan(centre + 60);
  });

  it('keeps the arrival trail continuous onto the shelf', () => {
    let prev = pathCenterX(-2140);
    for (let z = -2150; z >= -2720; z -= 10) {
      const x = pathCenterX(z);
      expect(Math.abs(x - prev)).toBeLessThan(7);
      prev = x;
    }
  });

  it.each([false, true])(
    'mobile=%s: destination camera continues the heights seamlessly to the terrace',
    (isMobile) => {
      const heights = buildHeightsCameraKeys(isMobile);
      const dest = buildDestinationCameraKeys(isMobile);
      const hPos = heights.pos.getPointAt(1);
      const dPos = dest.pos.getPointAt(0);
      expect(dPos.x).toBeCloseTo(hPos.x, 6);
      expect(dPos.y).toBeCloseTo(hPos.y, 6);
      expect(dPos.z).toBeCloseTo(hPos.z, 6);
      const hLook = heights.look.getPointAt(1);
      const dLook = dest.look.getPointAt(0);
      expect(dLook.x).toBeCloseTo(hLook.x, 6);
      expect(dLook.y).toBeCloseTo(hLook.y, 6);
      expect(dLook.z).toBeCloseTo(hLook.z, 6);
      expect(dest.pos.getPointAt(1).z).toBeLessThan(-2600);
      expect(dest.look.getPointAt(1).z).toBeLessThan(-3000);
      for (let sIdx = 0; sIdx <= 200; sIdx++) {
        const u = sIdx / 200;
        const p = dest.pos.getPointAt(u);
        const l = dest.look.getPointAt(u);
        expect(l.z - p.z).toBeLessThan(0);
        expect(p.y).toBeGreaterThan(terrainHeightAt(p.x, p.z) - 0.01);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      }
    },
  );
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

describe('Phase 01 - terrain splat weights', () => {
  it('always sums to 1 across the world samples', () => {
    const pts: Array<[number, number]> = [
      [0, 0], [8, 12], [-18, -140], [15, -210], [90, -330], [-70, -300],
      [200, -1900], [-120, -1750], [34, -560], [140, -2620], [300, -1000],
      [-400, -600], [560, -1500],
    ];
    for (const [x, z] of pts) {
      const w = terrainSplatWeights(x, z);
      const sum = w.grass + w.soil + w.rock + w.scree;
      expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
      expect(w.grass).toBeGreaterThanOrEqual(0);
      expect(w.soil).toBeGreaterThanOrEqual(0);
      expect(w.rock).toBeGreaterThanOrEqual(0);
      expect(w.scree).toBeGreaterThanOrEqual(0);
    }
  });

  it('shoreline is dominant wet soil just off the river centre', () => {
    const x = riverCenterX(-222) + riverHalfWidthAt(-222) + 1;
    const w = terrainSplatWeights(x, -222);
    expect(w.soil).toBeGreaterThan(0.6);
    expect(w.grass).toBeLessThan(0.2);
  });

  it('steep valley walls go rock-dominant', () => {
    expect(terrainSplatWeights(-70, -300).rock).toBeGreaterThan(0.5);
  });

  it('forest floor is soil/litter dominant', () => {
    const w = terrainSplatWeights(34, -560);
    expect(w.soil).toBeGreaterThan(w.grass);
  });

  it('high massif takes scree or rock, never forest-green', () => {
    const w = terrainSplatWeights(-120, -1750);
    expect(w.grass).toBeLessThan(0.15);
    expect(w.rock + w.scree).toBeGreaterThan(0.7);
  });

  it('site keeps grass dominant under the portal', () => {
    expect(terrainSplatWeights(8, 12).grass).toBeGreaterThan(0.5);
  });
});
