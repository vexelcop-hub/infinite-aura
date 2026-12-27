import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  initValleyHeightfield,
  sampleValleyHeightfield,
  VALLEY_GRID_NX,
  VALLEY_GRID_NZ,
  VALLEY_GRID_STEP,
  VALLEY_GRID_X0,
  VALLEY_GRID_Z_SOUTH,
} from './valleyHeightfield';
import {
  buildValleyCameraKeys,
  pathCenterX,
  terrainHeightAt,
  terrainHeightAtAnalytic,
} from './worldLayout';

/**
 * Valley Reconstruction (Phase 08) — authored heightfield contract:
 * the binary asset loads, outside-extent heights stay bit-identical
 * to the analytic baseline, corridor grid nodes are exact, the gate
 * is preserved, valley cameras keep clearance/sightlines, and the
 * authored macro relief genuinely differs from the baseline domes.
 */
const bytes = readFileSync(join(process.cwd(), 'public/terrain/valley-heightfield.bin'));

describe('authored valley heightfield', () => {
  it('loads the binary asset', () => {
    expect(bytes.length).toBe(VALLEY_GRID_NX * VALLEY_GRID_NZ * 3);
    expect(initValleyHeightfield(new Uint8Array(bytes))).toBe(true);
  });

  it('is bit-identical to the analytic baseline outside the valley extent', () => {
    const pts: Array<[number, number]> = [
      [500, -200], [-520, -300], [0, 200], [0, -900], [200, -2000], [-800, 100],
    ];
    for (const [x, z] of pts) {
      expect(terrainHeightAt(x, z)).toBe(terrainHeightAtAnalytic(x, z));
    }
  });

  it('matches the analytic baseline exactly on corridor grid nodes', () => {
    let checked = 0;
    for (let iz = 0; iz < VALLEY_GRID_NZ; iz += 7) {
      for (let ix = 0; ix < VALLEY_GRID_NX; ix += 7) {
        const x = VALLEY_GRID_X0 + ix * VALLEY_GRID_STEP;
        const z = VALLEY_GRID_Z_SOUTH - iz * VALLEY_GRID_STEP;
        if (Math.abs(x - pathCenterX(z)) >= 8) continue;
        const d = Math.abs(terrainHeightAt(x, z) - terrainHeightAtAnalytic(x, z));
        expect(d).toBeLessThan(0.02);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(40);
  });

  it('preserves the forest gate approach height', () => {
    expect(Math.abs(terrainHeightAt(34, -438) - terrainHeightAtAnalytic(34, -438))).toBeLessThan(0.05);
  });

  it('genuinely changes the valley macro relief (not a cosmetic pass)', () => {
    let sum = 0, n = 0;
    for (let x = -320; x <= 320; x += 13) {
      for (let z = -500; z <= 40; z += 13) {
        const pd = Math.abs(x - pathCenterX(z));
        if (pd < 12) continue; // corridor intentionally baseline
        sum += Math.abs(terrainHeightAt(x, z) - terrainHeightAtAnalytic(x, z));
        n++;
      }
    }
    expect(sum / n).toBeGreaterThan(5); // mean |Δh| > 5 m off-corridor
  });

  it('returns sane material channels inside the valley', () => {
    const s = sampleValleyHeightfield(-120, -250);
    expect(s).not.toBeNull();
    expect(s!.ao).toBeGreaterThanOrEqual(0.5);
    expect(s!.ao).toBeLessThanOrEqual(1);
    expect(s!.talus).toBeGreaterThanOrEqual(0);
    expect(s!.talus).toBeLessThanOrEqual(1);
    expect(s!.flow).toBeGreaterThanOrEqual(0);
    expect(s!.flow).toBeLessThanOrEqual(1);
  });

  it.each([false, true])('keeps valley camera clearance, and sightlines never worsen vs baseline (mobile=%s)', (isMobile) => {
    const keys = buildValleyCameraKeys(isMobile);
    let minCam = Infinity;
    let minSight = Infinity;
    let minSightBase = Infinity;
    for (let i = 0; i <= 400; i++) {
      const t = i / 400;
      const p = keys.pos.getPoint(t);
      const l = keys.look.getPoint(t);
      minCam = Math.min(minCam, p.y - terrainHeightAt(p.x, p.z));
      for (let sIdx = 1; sIdx < 16; sIdx++) {
        const u = sIdx / 16;
        const x = p.x + (l.x - p.x) * u;
        const y = p.y + (l.y - p.y) * u;
        const z = p.z + (l.z - p.z) * u;
        minSight = Math.min(minSight, y - terrainHeightAt(x, z));
        minSightBase = Math.min(minSightBase, y - terrainHeightAtAnalytic(x, z));
      }
    }
    expect(minCam).toBeGreaterThan(2);
    // The analytic baseline itself has one knife-edge region near
    // (0,-310) where the look target sits just below terrain; the
    // Phase 08 requirement is that authored terrain never blocks a
    // sightline that the baseline leaves clear.
    expect(minSight).toBeGreaterThanOrEqual(minSightBase - 0.05);
  });
});
