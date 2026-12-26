import { describe, expect, it } from 'vitest';
import {
  CHAPTER_BEATS,
  CHAPTER_ORDER,
  beatEase,
  chapterFovAt,
} from './worldLayout';

describe('Phase 05 choreography — beat easing', () => {
  it('holds still through dwells, glides between, settles at the end', () => {
    expect(beatEase(0, 0.12, 0.05)).toBe(0);
    expect(beatEase(0.1, 0.12, 0.05)).toBe(0);
    expect(beatEase(0.12, 0.12, 0.05)).toBe(0);
    expect(beatEase(0.95, 0.12, 0.05)).toBe(1);
    expect(beatEase(1, 0.12, 0.05)).toBe(1);
    const mid = beatEase(0.535, 0.12, 0.05);
    expect(mid).toBeGreaterThan(0.45);
    expect(mid).toBeLessThan(0.55);
  });

  it('is monotonic for every chapter profile, in both directions', () => {
    for (const ch of CHAPTER_ORDER) {
      const b = CHAPTER_BEATS[ch];
      let prev = -1;
      for (let t = 0; t <= 1.0001; t += 0.02) {
        const e = beatEase(Math.min(1, t), b.dwellIn, b.dwellOut);
        expect(e).toBeGreaterThanOrEqual(prev);
        expect(e).toBeGreaterThanOrEqual(0);
        expect(e).toBeLessThanOrEqual(1);
        prev = e;
      }
      expect(prev).toBe(1);
    }
  });

  it('keeps a real glide (dwells never swallow the chapter)', () => {
    for (const ch of CHAPTER_ORDER) {
      const b = CHAPTER_BEATS[ch];
      expect(b.dwellIn + b.dwellOut).toBeLessThan(0.5);
      expect(b.lookLead).toBeGreaterThanOrEqual(0);
      expect(b.lookLead).toBeLessThanOrEqual(0.08);
    }
  });
});

describe('Phase 05 choreography — focal length', () => {
  it('chains continuously across chapter joins (no FOV pops)', () => {
    for (const isMobile of [false, true]) {
      for (let i = 0; i < CHAPTER_ORDER.length - 1; i++) {
        const end = chapterFovAt(CHAPTER_ORDER[i], 1, isMobile);
        const start = chapterFovAt(CHAPTER_ORDER[i + 1], 0, isMobile);
        expect(end).toBeCloseTo(start, 6);
      }
    }
  });

  it('stays in sane photographic ranges on both tiers', () => {
    for (const ch of CHAPTER_ORDER) {
      for (const t of [0, 0.5, 1]) {
        const d = chapterFovAt(ch, t, false);
        const m = chapterFovAt(ch, t, true);
        expect(d).toBeGreaterThanOrEqual(38);
        expect(d).toBeLessThanOrEqual(58);
        expect(m).toBeCloseTo(d + 13, 6);
      }
    }
  });

  it('opens at the portrait 47mm-equivalent and widens for the water reveal', () => {
    expect(chapterFovAt('opening', 0, false)).toBe(47);
    expect(chapterFovAt('water', 1, false)).toBeGreaterThan(chapterFovAt('water', 0, false));
    expect(chapterFovAt('forest', 1, false)).toBeLessThan(chapterFovAt('forest', 0, false));
  });
});
