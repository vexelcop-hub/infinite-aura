import { beforeAll, describe, expect, it } from 'vitest';
import {
  VEGETATION_SPECIES,
  VEG_HEROES,
  VEG_HERO_ROCKS,
  buildCameraKeys,
  buildDestinationCameraKeys,
  buildForestCameraKeys,
  buildHeightsCameraKeys,
  buildValleyCameraKeys,
  buildVegetationPlacements,
  buildWaterCameraKeys,
  greatWaterLevelAt,
  pathCenterX,
  routeDistanceAt,
  terrainHeightAt,
  terrainSplatWeights,
  waterYAt,
  type VegetationPlan,
  type VegetationTier,
} from './worldLayout';

let desktop: VegetationPlan;
let mobile: VegetationPlan;

beforeAll(() => {
  desktop = buildVegetationPlacements('desktop');
  mobile = buildVegetationPlacements('mobile');
}, 120_000);

const CATS = ['trees', 'saplings', 'bushes', 'grass', 'debris', 'rocks'] as const;
const scatterTrees = () => desktop.trees.filter((p) => !p.hero);

describe('Phase 02 vegetation — deterministic generation', () => {
  it('produces identical plans on repeated builds', () => {
    const again = buildVegetationPlacements('desktop');
    expect(JSON.stringify(again)).toBe(JSON.stringify(desktop));
  }, 120_000);

  it('mobile plan is a strict subset of the desktop plan (same seeds)', () => {
    const key = (p: VegetationPlan['trees'][number]) => `${p.species}|${p.x.toFixed(2)}|${p.z.toFixed(2)}`;
    const desktopKeys = new Set(desktop.trees.map(key));
    for (const p of mobile.trees) {
      if (p.hero) continue;
      expect(desktopKeys.has(key(p))).toBe(true);
    }
    for (const cat of CATS) {
      expect(mobile[cat].length).toBeLessThan(desktop[cat].length);
    }
  });

  it('keeps every scatter scale inside its species range', () => {
    for (const cat of CATS) {
      for (const p of desktop[cat]) {
        if (p.hero) continue;
        const meta = VEGETATION_SPECIES[p.species];
        expect(p.scale).toBeGreaterThanOrEqual(meta.scaleMin - 1e-9);
        expect(p.scale).toBeLessThanOrEqual(meta.scaleMax + 1e-9);
        expect(p.shade).toBeGreaterThanOrEqual(0.8);
        expect(p.shade).toBeLessThanOrEqual(1.15);
      }
    }
  });

  it('preserves the authored heroes and outcrops', () => {
    expect(desktop.trees.filter((p) => p.hero)).toHaveLength(VEG_HEROES.length);
    expect(desktop.rocks.filter((p) => p.hero)).toHaveLength(VEG_HERO_ROCKS.length);
  });
});

describe('Phase 02 vegetation — species library coverage', () => {
  it('fields at least five distinct tree species on desktop', () => {
    const species = new Set(scatterTrees().map((p) => p.species));
    expect(species.size).toBeGreaterThanOrEqual(5);
    expect(species.has('island-tree-03')).toBe(true);
    expect(species.has('fir-tree-01')).toBe(true);
    expect(species.has('quiver-tree-01')).toBe(true);
  });

  it('populates every ecosystem category on both tiers', () => {
    for (const plan of [desktop, mobile]) {
      for (const cat of CATS) expect(plan[cat].length).toBeGreaterThan(0);
    }
    const bushSpecies = new Set(desktop.bushes.map((p) => p.species));
    expect(bushSpecies.size).toBeGreaterThanOrEqual(4);
    const debrisSpecies = new Set(desktop.debris.map((p) => p.species));
    expect(debrisSpecies.size).toBeGreaterThanOrEqual(3);
  });

  it('assigns hi LOD only inside the desktop near-route band; mobile is all lo', () => {
    for (const p of desktop.trees) {
      if (p.lod === 'hi' && !p.hero) expect(routeDistanceAt(p.x, p.z)).toBeLessThan(36.5);
    }
    for (const cat of CATS) {
      for (const p of mobile[cat]) expect(p.lod).toBe('lo');
    }
  });
});

describe('Phase 02 vegetation — ecological zones & clearances', () => {
  it('keeps the portal disc and approach walk free of scatter trees', () => {
    for (const p of scatterTrees()) {
      expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(30);
      if (p.z > -12 && p.z < 68) expect(Math.abs(p.x)).toBeGreaterThanOrEqual(7.5);
    }
  });

  it('keeps the trail corridor clear everywhere', () => {
    for (const p of scatterTrees()) {
      if (p.z < -30) expect(Math.abs(p.x - pathCenterX(p.z))).toBeGreaterThanOrEqual(4.9);
    }
  });

  it('keeps the Sky Stair corridor free of trees', () => {
    const pts = [[178, -1655], [215, -1760], [255, -1870], [285, -1965], [300, -2030]];
    const distSeg = (x: number, z: number) => {
      let best = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
        best = Math.min(best, Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t)));
      }
      return best;
    };
    for (const p of scatterTrees()) expect(distSeg(p.x, p.z)).toBeGreaterThanOrEqual(15.9);
  });

  it('keeps the destination runway strip and deep shelf interior clear', () => {
    for (const cat of CATS) {
      for (const p of desktop[cat]) {
        expect(Math.abs(p.x - 140) < 24 && p.z > -2680 && p.z < -2400).toBe(false);
      }
    }
    for (const p of scatterTrees()) {
      const e = Math.hypot((p.x - 140) / 270, (p.z + 2620) / 310);
      expect(e).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('frames the destination with rim trees but no interior forest', () => {
    const rim = desktop.trees.filter((p) => {
      const e = Math.hypot((p.x - 140) / 270, (p.z + 2620) / 310);
      return e >= 0.42 && e < 1.05;
    });
    expect(rim.length).toBeGreaterThanOrEqual(3);
  });

  it('grows a real forest core, then thins upslope to a fir treeline', () => {
    const forestCore = scatterTrees().filter((p) => p.z < -430 && p.z > -780 && routeDistanceAt(p.x, p.z) < 90);
    expect(forestCore.length).toBeGreaterThanOrEqual(20);
    const heights = scatterTrees().filter((p) => p.z < -1350);
    expect(heights.length).toBeGreaterThan(0);
    expect(heights.length).toBeLessThan(forestCore.length);
    expect(heights.filter((p) => p.species === 'fir-tree-01').length).toBeGreaterThanOrEqual(3);
    expect(scatterTrees().filter((p) => p.y > 140)).toHaveLength(0);
  });

  it('never plants trees in the water or on Phase 01 scree', () => {
    for (const p of scatterTrees()) {
      if (p.z < -14) {
        const level = p.z > -760 ? waterYAt(p.z) : greatWaterLevelAt(p.z);
        expect(p.y).toBeGreaterThanOrEqual(level + 1.15 - 1e-6);
      }
      const s = terrainSplatWeights(p.x, p.z);
      expect(s.grass + s.soil).toBeGreaterThanOrEqual(0.38 - 1e-9);
      expect(s.scree).toBeLessThanOrEqual(0.62 + 1e-9);
      const rise =
        Math.abs(terrainHeightAt(p.x + 1.5, p.z) - terrainHeightAt(p.x - 1.5, p.z)) +
        Math.abs(terrainHeightAt(p.x, p.z + 1.5) - terrainHeightAt(p.x, p.z - 1.5));
      expect(rise).toBeLessThanOrEqual(3.9 + 1e-9);
    }
  });

  it('dresses shorelines with bermuda turf', () => {
    const shore = desktop.grass.filter((p) => {
      if (p.species !== 'grass-bermuda-01' || p.z >= -14) return false;
      const level = p.z > -760 ? waterYAt(p.z) : greatWaterLevelAt(p.z);
      return p.y < level + 3.5;
    });
    expect(shore.length).toBeGreaterThanOrEqual(15);
  });
});

describe('Phase 02 vegetation — triangle budgets', () => {
  // Conservative visibility proxy: per-placement cone test (67° half-angle,
  // wider than the real ~43° horizontal half-FOV) inside per-category
  // radii, sampled along all six chapter camera curves.
  const RADII: Record<(typeof CATS)[number], number> = {
    trees: 420, saplings: 420, bushes: 260, grass: 140, debris: 420, rocks: 420,
  };
  function worstTris(tier: VegetationTier, plan: VegetationPlan): number {
    const builders = [
      buildCameraKeys, buildValleyCameraKeys, buildForestCameraKeys,
      buildWaterCameraKeys, buildHeightsCameraKeys, buildDestinationCameraKeys,
    ];
    const tris = (p: VegetationPlan['trees'][number]) =>
      tier === 'desktop' && p.lod === 'hi' ? VEGETATION_SPECIES[p.species].trisHi : VEGETATION_SPECIES[p.species].trisLo;
    let worst = 0;
    for (const route of builders) {
      const keys = route(tier === 'mobile');
      for (let i = 0; i <= 20; i++) {
        const c = keys.pos.getPoint(i / 20);
        const l = keys.look.getPoint(i / 20);
        let dx = l.x - c.x;
        let dz = l.z - c.z;
        const len = Math.hypot(dx, dz) || 1;
        dx /= len; dz /= len;
        let sum = 0;
        for (const cat of CATS) {
          const R = RADII[cat];
          for (const p of plan[cat]) {
            const px = p.x - c.x;
            const pz = p.z - c.z;
            const d2 = px * px + pz * pz;
            if (d2 > R * R) continue;
            if ((px * dx + pz * dz) / (Math.sqrt(d2) || 1) < 0.55) continue;
            sum += tris(p);
          }
        }
        if (sum > worst) worst = sum;
      }
    }
    return worst;
  }

  it('desktop stays within the 6M visible-triangle budget', () => {
    expect(worstTris('desktop', desktop)).toBeLessThanOrEqual(6_000_000);
  }, 120_000);

  it('mobile stays within the 2M visible-triangle budget', () => {
    expect(worstTris('mobile', mobile)).toBeLessThanOrEqual(2_000_000);
  }, 120_000);
});
