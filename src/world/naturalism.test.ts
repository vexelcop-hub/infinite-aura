import { describe, expect, it } from 'vitest';
import { lightingConfigForTier } from './atmosphere';
import {
  TERRAIN_GRASS_TINT,
  TERRAIN_SCREE_TINT,
  TERRAIN_SOIL_TINT,
  VEGETATION_SPECIES,
  buildVegetationPlacements,
  terrainMacroFactor,
  vegPatchiness,
} from './worldLayout';

describe('Naturalism — terrain macro variation', () => {
  it('stays in a believable tonal band with real patch-to-patch spread', () => {
    let min = Infinity, max = -Infinity, sum = 0, n = 0;
    for (let x = -300; x <= 300; x += 17) {
      for (let z = -1600; z <= 0; z += 19) {
        const f = terrainMacroFactor(x, z);
        min = Math.min(min, f); max = Math.max(max, f); sum += f; n++;
      }
    }
    expect(min).toBeGreaterThanOrEqual(0.8);
    expect(max).toBeLessThanOrEqual(1.14);
    expect(max - min).toBeGreaterThan(0.18); // visible patchiness, not a flat wash
    expect(sum / n).toBeGreaterThan(0.93);
    expect(sum / n).toBeLessThan(1.03); // mean-preserving: overall exposure unchanged
  });

  it('deepens grass/soil layers instead of brightening them', () => {
    for (const tint of [TERRAIN_GRASS_TINT, TERRAIN_SOIL_TINT, TERRAIN_SCREE_TINT]) {
      for (const c of tint) expect(c).toBeLessThanOrEqual(1);
    }
    const grassLum = TERRAIN_GRASS_TINT[0] * 0.3 + TERRAIN_GRASS_TINT[1] * 0.5 + TERRAIN_GRASS_TINT[2] * 0.2;
    expect(grassLum).toBeLessThan(0.92);
    // grass keeps its green lead after tinting
    expect(TERRAIN_GRASS_TINT[1]).toBeGreaterThan(TERRAIN_GRASS_TINT[0]);
    expect(TERRAIN_GRASS_TINT[1]).toBeGreaterThan(TERRAIN_GRASS_TINT[2]);
  });
});

describe('Naturalism — meadow patchiness', () => {
  it('produces real clumps and clearings over the valley floor', () => {
    let low = 0, high = 0, n = 0, sum = 0;
    for (let x = -260; x <= 260; x += 13) {
      for (let z = -760; z <= -40; z += 13) {
        const p = vegPatchiness(x, z);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
        if (p < 0.3) low++;
        if (p > 0.7) high++;
        sum += p; n++;
      }
    }
    expect(low / n).toBeGreaterThan(0.08); // clearings exist (two-octave noise concentrates near 0.5)
    expect(high / n).toBeGreaterThan(0.08); // clumps exist
    expect(sum / n).toBeGreaterThan(0.42);
    expect(sum / n).toBeLessThan(0.58); // mean ~0.5: counts preserved
  });

  it('is deterministic', () => {
    expect(vegPatchiness(31.4, -512.8)).toBe(vegPatchiness(31.4, -512.8));
    expect(terrainMacroFactor(-88.2, -1040.5)).toBe(terrainMacroFactor(-88.2, -1040.5));
  });

  it('actually clumps the placement output (not just the noise field)', () => {
    const plan = buildVegetationPlacements('desktop');
    // Grass density in high-patch cells should clearly exceed low-patch cells.
    const buckets = [0, 0, 0, 0]; // density by patchiness quartile (grass+ bush)
    const counts = [0, 0, 0, 0];
    const probe = [...plan.grass, ...plan.bushes];
    for (const p of probe) {
      if (p.z > -40 || p.z < -760) continue;
      const q = Math.min(3, Math.floor(vegPatchiness(p.x, p.z) * 4));
      buckets[q]++; counts[q]++;
    }
    // Compare counts per unit patch-area — high patch cells hold more plants.
    const areas = [0, 0, 0, 0];
    for (let x = -260; x <= 260; x += 7) {
      for (let z = -760; z <= -40; z += 7) {
        areas[Math.min(3, Math.floor(vegPatchiness(x, z) * 4))]++;
      }
    }
    const dens = buckets.map((c, i) => c / Math.max(1, areas[i]));
    expect(dens[3]).toBeGreaterThan(dens[0] * 1.4);
  });
});

describe('Naturalism — vegetation scale & finish restraint', () => {
  it('scales meadow tufts up so they read at journey distance', () => {
    expect(VEGETATION_SPECIES['grass-medium-02'].scaleMax).toBeGreaterThanOrEqual(2.5);
    expect(VEGETATION_SPECIES['grass-bermuda-01'].scaleMax).toBeGreaterThanOrEqual(3.4);
  });

  it('keeps the finishing pass a whisper (photograph, not filter)', () => {
    const f = lightingConfigForTier('desktop').finishing;
    expect(f.vignette).toBeLessThanOrEqual(0.15);
    expect(f.grain).toBeLessThanOrEqual(0.01);
    expect(f.contrast).toBeLessThanOrEqual(1.04);
  });
});
