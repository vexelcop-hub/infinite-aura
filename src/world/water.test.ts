import { describe, expect, it } from 'vitest';
import {
  LAKE_WAVES,
  WATER_DEEP,
  WATER_MID,
  WATER_SHALLOW,
  greatWaterLevelAt,
  lakeDepthAt,
  lakeWaveHeight,
  riverCenterX,
  riverDepthAt,
  riverHalfWidthAt,
  shorelineFoamFactor,
  terrainHeightAt,
  waterConfigForTier,
  waterDepthFactor,
  waterYAt,
} from './worldLayout';

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};

describe('Phase 03 water — wave displacement', () => {
  it('keeps swell calm on a vast lake (|h| ≤ Σ amps, and it actually moves)', () => {
    const sumAmp = LAKE_WAVES.reduce((a, w) => a + w.amp, 0);
    expect(sumAmp).toBeLessThanOrEqual(0.12);
    let peak = 0;
    for (const t of [0, 1.7, 4.3, 11.9, 40]) {
      for (let x = -300; x <= 600; x += 37) {
        for (let z = -1500; z <= -740; z += 41) {
          peak = Math.max(peak, Math.abs(lakeWaveHeight(x, z, t)));
        }
      }
    }
    expect(peak).toBeLessThanOrEqual(sumAmp + 1e-9);
    expect(peak).toBeGreaterThan(0.06);
  });
});

describe('Phase 03 water — depth & colour relationships', () => {
  it('depth factor rises monotonically from shore to deep', () => {
    expect(waterDepthFactor(0)).toBe(0);
    expect(waterDepthFactor(-2)).toBe(0);
    let prev = -1;
    for (const d of [0, 0.25, 0.5, 1, 2, 4, 7, 12]) {
      const f = waterDepthFactor(d);
      expect(f).toBeGreaterThan(prev);
      prev = f;
    }
    expect(waterDepthFactor(0.5)).toBeLessThan(0.3);
    expect(waterDepthFactor(7)).toBeGreaterThan(0.9);
  });

  it('orders the palette shallow → mid → deep by luminance', () => {
    expect(lum(WATER_SHALLOW)).toBeGreaterThan(lum(WATER_MID));
    expect(lum(WATER_MID)).toBeGreaterThan(lum(WATER_DEEP));
  });

  it('foam band hugs the waterline and dies by 0.55 m', () => {
    expect(shorelineFoamFactor(0)).toBe(1);
    expect(shorelineFoamFactor(-1)).toBe(1);
    expect(shorelineFoamFactor(0.55)).toBe(0);
    expect(shorelineFoamFactor(2)).toBe(0);
    expect(shorelineFoamFactor(0.275)).toBeCloseTo(0.5, 5);
  });
});

describe('Phase 03 water — lake depth, shores, islands', () => {
  it('is deep at the basin centre and emergent at every island', () => {
    expect(lakeDepthAt(190, -1080)).toBeGreaterThan(4);
    for (const [x, z] of [[10, -1020], [230, -1130], [150, -905]] as const) {
      expect(terrainHeightAt(x, z)).toBeGreaterThan(greatWaterLevelAt(z) + 2);
      expect(lakeDepthAt(x, z)).toBeLessThan(-2);
    }
  });

  it('crosses zero depth along a west shore ray (no dry gap / no wall)', () => {
    let crossings = 0;
    let prev = lakeDepthAt(190, -1080);
    for (let x = 188; x >= -260; x -= 2) {
      const d = lakeDepthAt(x, -1080);
      if ((prev > 0 && d <= 0) || (prev <= 0 && d > 0)) crossings++;
      prev = d;
    }
    expect(crossings).toBeGreaterThanOrEqual(1);
  });

  it('stays finite across the whole basin rectangle', () => {
    for (let x = -320; x <= 640; x += 53) {
      for (let z = -1500; z <= -740; z += 47) {
        expect(Number.isFinite(lakeDepthAt(x, z))).toBe(true);
      }
    }
  });
});

describe('Phase 03 water — river continuity', () => {
  it('descends monotonically and never runs dry at the centreline', () => {
    let prev = Infinity;
    let minDepth = Infinity;
    for (let z = -22; z >= -795; z -= 3) {
      const y = waterYAt(z);
      expect(y).toBeLessThanOrEqual(prev + 1e-9);
      prev = y;
      expect(riverHalfWidthAt(z)).toBeGreaterThan(0);
    }
    for (let z = -22; z >= -795; z -= 7) {
      minDepth = Math.min(minDepth, riverDepthAt(riverCenterX(z), z));
    }
    expect(minDepth).toBeGreaterThan(0.4);
  });

  it('widens into the lake band, then narrows again', () => {
    expect(riverHalfWidthAt(-222)).toBeGreaterThan(riverHalfWidthAt(-60));
    expect(riverHalfWidthAt(-222)).toBeGreaterThan(riverHalfWidthAt(-500));
  });

  it('meets the great-water level seamlessly at the junction', () => {
    expect(Math.abs(waterYAt(-745) - greatWaterLevelAt(-745))).toBeLessThan(0.01);
    expect(Math.abs(waterYAt(-772) - greatWaterLevelAt(-772))).toBeLessThan(0.02);
  });
});

describe('Phase 03 water — desktop/mobile configuration', () => {
  it('scales resolution, waves and detail down for mobile', () => {
    const d = waterConfigForTier('desktop');
    const m = waterConfigForTier('mobile');
    expect(m.lakeSegs).toBeLessThan(d.lakeSegs);
    expect(m.waves).toBeLessThanOrEqual(d.waves);
    expect(m.detailOctaves).toBeLessThan(d.detailOctaves);
    expect(m.foamOctaves).toBeLessThanOrEqual(d.foamOctaves);
    expect(d.waves).toBeLessThanOrEqual(LAKE_WAVES.length);
  });
});
