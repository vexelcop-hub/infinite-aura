import { describe, expect, it } from 'vitest';
import {
  MIST_PATCHES,
  fogFactorAt,
  lightingConfigForTier,
} from './atmosphere';
import { lakeDepthAt, riverCenterX, riverDepthAt } from './worldLayout';

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};

describe('Phase 04 atmosphere — aerial perspective (FogExp2 mirror)', () => {
  const d = lightingConfigForTier('desktop');

  it('keeps the near field clear and veils distance gradually', () => {
    expect(fogFactorAt(0, d.fogDensity)).toBe(0);
    expect(fogFactorAt(100, d.fogDensity)).toBeLessThan(0.01);
    expect(fogFactorAt(300, d.fogDensity)).toBeLessThan(0.05);
    expect(fogFactorAt(800, d.fogDensity)).toBeGreaterThan(0.12);
    expect(fogFactorAt(800, d.fogDensity)).toBeLessThan(0.25);
    // Destination range: veiled (~half) but still present, never erased.
    expect(fogFactorAt(1500, d.fogDensity)).toBeGreaterThan(0.4);
    expect(fogFactorAt(1500, d.fogDensity)).toBeLessThan(0.65);
    // Far ridges dissolve into haze without a hard horizon cliff.
    expect(fogFactorAt(2800, d.fogDensity)).toBeGreaterThan(0.85);
  });

  it('is monotonic with distance', () => {
    let prev = -1;
    for (const dist of [0, 50, 150, 400, 900, 1600, 2400, 3200]) {
      const f = fogFactorAt(dist, d.fogDensity);
      expect(f).toBeGreaterThan(prev);
      prev = f;
    }
  });

  it('uses a sage haze colour, not a grey/white wash', () => {
    const n = parseInt(d.fogColor.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    expect(lum(d.fogColor)).toBeLessThan(205); // ≤ 0.8 on the 0–255 scale
    expect(g).toBeGreaterThan(r); // green-leaning natural haze
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(40); // restrained, not saturated
  });

  it('shares one atmosphere across tiers (same fog)', () => {
    const m = lightingConfigForTier('mobile');
    expect(m.fogDensity).toBe(d.fogDensity);
    expect(m.fogColor).toBe(d.fogColor);
  });
});

describe('Phase 04 atmosphere — daylight balance', () => {
  it.each(['desktop', 'mobile'] as const)('%s keeps directional contrast with readable shadows', (tier) => {
    const c = lightingConfigForTier(tier);
    const ratio = c.sunIntensity / c.hemiIntensity;
    expect(ratio).toBeGreaterThan(5); // sunlit/shaded separation, not flat
    expect(ratio).toBeLessThan(10); // shadows stay detailed, not black
    expect(c.exposure).toBeGreaterThanOrEqual(1.0);
    expect(c.exposure).toBeLessThanOrEqual(1.2);
    // Warm sun against cooler sky fill — no single-cast wash.
    expect(lum(c.sunColor)).toBeGreaterThan(200);
    const sky = parseInt(c.hemiSkyColor.slice(1), 16);
    expect(sky & 255).toBeGreaterThan((sky >> 16) & 255); // blue > red in sky fill
  });
});

describe('Phase 04 atmosphere — shadow policy', () => {
  it('scales map size and normal bias by tier texel size', () => {
    const d = lightingConfigForTier('desktop');
    const m = lightingConfigForTier('mobile');
    expect(d.shadowMapSize).toBeGreaterThan(m.shadowMapSize);
    const dTexel = (d.shadowExtent * 2) / d.shadowMapSize;
    const mTexel = (m.shadowExtent * 2) / m.shadowMapSize;
    expect(mTexel).toBeGreaterThan(dTexel);
    expect(m.shadowNormalBias).toBeGreaterThanOrEqual(d.shadowNormalBias);
    for (const ratio of [d.shadowNormalBias / dTexel, m.shadowNormalBias / mTexel]) {
      expect(ratio).toBeGreaterThanOrEqual(0.3); // enough to suppress acne…
      expect(ratio).toBeLessThanOrEqual(1.0); // …without peter-panning contact shadows
    }
    expect(d.shadowNormalBias).toBeGreaterThan(0);
    expect(Math.abs(d.shadowBias)).toBeLessThan(0.001);
  });
});

describe('Phase 04 atmosphere — cinematic finishing restraint', () => {
  it('desktop gets a whisper of finish; mobile gets none', () => {
    const d = lightingConfigForTier('desktop').finishing;
    const m = lightingConfigForTier('mobile').finishing;
    expect(d.enabled).toBe(true);
    expect(d.vignette).toBeGreaterThan(0);
    expect(d.vignette).toBeLessThanOrEqual(0.25);
    expect(d.grain).toBeGreaterThan(0);
    expect(d.grain).toBeLessThanOrEqual(0.02);
    expect(d.contrast).toBeGreaterThan(1);
    expect(d.contrast).toBeLessThanOrEqual(1.08);
    expect(m.enabled).toBe(false);
    expect(m.vignette).toBe(0);
    expect(m.grain).toBe(0);
  });
});

describe('Phase 04 atmosphere — valley mist placement', () => {
  it('keeps patches faint, bounded, and over the right surfaces', () => {
    expect(MIST_PATCHES.length).toBeGreaterThan(0);
    expect(MIST_PATCHES.length).toBeLessThanOrEqual(8);
    for (const p of MIST_PATCHES) {
      expect(p.opacity).toBeGreaterThan(0);
      expect(p.opacity).toBeLessThanOrEqual(0.1);
      expect(p.radius).toBeGreaterThanOrEqual(60);
      expect(p.radius).toBeLessThanOrEqual(160);
      expect(p.lift).toBeGreaterThanOrEqual(1.4);
      if (p.surface === 'lake') expect(lakeDepthAt(p.x, p.z)).toBeGreaterThan(1);
      if (p.surface === 'river') {
        expect(Math.abs(p.x - riverCenterX(p.z))).toBeLessThan(6);
        expect(riverDepthAt(p.x, p.z)).toBeGreaterThan(0);
      }
      if (p.surface === 'terrain') expect(riverDepthAt(p.x, p.z)).toBeLessThan(0);
    }
  });
});
