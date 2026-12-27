/**
 * Valley Reconstruction (Phase 08) — authored Valley heightfield asset.
 *
 * Binary data at `/terrain/valley-heightfield.bin`, generated offline by
 * `scripts/build-valley-terrain.mjs` (see docs/valley-terrain.md for the
 * full method and provenance). Layout (little-endian, row-major from
 * the south edge): NX*NZ uint16 heights in centimetres offset by
 * −20 m, then NX*NZ packed material bytes (bits 0–2 baked AO,
 * bits 3–5 talus, bits 6–7 flow/wetness).
 *
 * The sampler is synchronous once initialised. WorldPreview preloads
 * the asset before constructing WorldScene; unit tests initialise it
 * from disk. Until initialised, sampling returns null and
 * terrainHeightAt falls back to the analytic baseline.
 */
export const VALLEY_GRID_NX = 361;
export const VALLEY_GRID_NZ = 291;
export const VALLEY_GRID_STEP = 2;
export const VALLEY_GRID_X0 = -360;
export const VALLEY_GRID_Z_SOUTH = 60;

const CELLS = VALLEY_GRID_NX * VALLEY_GRID_NZ;
let heights: Uint16Array | null = null;
let packed: Uint8Array | null = null;

/** Initialise from raw asset bytes. Returns false on a short buffer. */
export function initValleyHeightfield(bytes: Uint8Array): boolean {
  if (bytes.length < CELLS * 3) return false;
  // Uint8Array.slice copies, so the buffer is 2-byte aligned at offset 0.
  heights = new Uint16Array(bytes.slice(0, CELLS * 2).buffer);
  packed = bytes.slice(CELLS * 2, CELLS * 3);
  return true;
}

/** Fetch + initialise the asset (browser path). Failure = analytic fallback. */
export async function loadValleyHeightfield(
  url = '/terrain/valley-heightfield.bin',
): Promise<boolean> {
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    return initValleyHeightfield(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return false;
  }
}

export function valleyHeightfieldReady(): boolean {
  return heights !== null;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth01 = (t: number) => {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
};

export interface ValleySample {
  h: number;
  /** Baked curvature AO multiplier, 0.5..1. */
  ao: number;
  /** Talus/scree propensity, 0..1. */
  talus: number;
  /** Gully-flow wetness, 0..1. */
  flow: number;
  /** Edge weight: 1 inside the grid, fading to 0 at the border. */
  w: number;
}

/** Bilinear sample of the authored Valley heightfield, or null outside/unloaded. */
export function sampleValleyHeightfield(x: number, z: number): ValleySample | null {
  if (!heights || !packed) return null;
  const gx = (x - VALLEY_GRID_X0) / VALLEY_GRID_STEP;
  const gz = (VALLEY_GRID_Z_SOUTH - z) / VALLEY_GRID_STEP;
  if (gx < 0 || gz < 0 || gx > VALLEY_GRID_NX - 1 || gz > VALLEY_GRID_NZ - 1) return null;
  const db = Math.min(gx, VALLEY_GRID_NX - 1 - gx, gz, VALLEY_GRID_NZ - 1 - gz) * VALLEY_GRID_STEP;
  const w = smooth01(db / 24);
  if (w <= 0) return null;
  const x0 = Math.min(VALLEY_GRID_NX - 2, Math.floor(gx));
  const z0 = Math.min(VALLEY_GRID_NZ - 2, Math.floor(gz));
  const fx = clamp01(gx - x0);
  const fz = clamp01(gz - z0);
  const i = z0 * VALLEY_GRID_NX + x0;
  const H = heights;
  const hAt = (k: number) => (H[k] as number) / 100 - 20;
  const h = (hAt(i) * (1 - fx) + hAt(i + 1) * fx) * (1 - fz) + (hAt(i + VALLEY_GRID_NX) * (1 - fx) + hAt(i + VALLEY_GRID_NX + 1) * fx) * fz;
  const P = packed;
  const chan = (k: number) => {
    const q = P[k] as number;
    return {
      ao: 0.5 + ((q & 7) / 7) * 0.5,
      talus: ((q >> 3) & 7) / 7,
      flow: ((q >> 6) & 3) / 3,
    };
  };
  const c00 = chan(i), c10 = chan(i + 1), c01 = chan(i + VALLEY_GRID_NX), c11 = chan(i + VALLEY_GRID_NX + 1);
  const mix4 = (a: number, b: number, c: number, d: number) => (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  return {
    h,
    ao: mix4(c00.ao, c10.ao, c01.ao, c11.ao),
    talus: mix4(c00.talus, c10.talus, c01.talus, c11.talus),
    flow: mix4(c00.flow, c10.flow, c01.flow, c11.flow),
    w,
  };
}
