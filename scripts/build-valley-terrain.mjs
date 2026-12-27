// Valley Reconstruction (Phase 08) — offline authored terrain builder.
//
// Produces public/terrain/valley-heightfield.bin, consumed at runtime by
// src/world/valleyHeightfield.ts. Regenerate: node scripts/build-valley-terrain.mjs
//
// SOURCE / PROVENANCE: this is a SYNTHETIC, deliberately authored
// heightfield — not a DEM and not scanned data. No external elevation
// data was used (none could be obtained in this environment: DEM hosts
// are unreachable, and the public 30-90 m products are far too coarse
// for a 720 m valley). The landforms are constructed from explicit
// geological design primitives (asymmetric valley cross-sections with
// talus aprons, cliff bands, ledges and crest ridgelines with back
// slopes; connected spur ridges; tributary gully networks with
// alluvial fans; a stepped, lobate headwall with a gate notch), then
// refined with thermal/hydraulic erosion. The signed-off analytic
// baseline (afbee70) is used ONLY as (a) the blend target inside strict
// constraint masks (portal disc, trail/camera corridor, river channel,
// waterline, gate approach, grid borders) so the existing journey —
// cameras, path, water, grounding — is preserved, and (b) a Δh
// reporting reference. See docs/valley-terrain.md.
//
// Output format (little-endian, row-major from the south edge):
//   heights: NX*NZ uint16, centimetres offset by -20 m
//   packed:  NX*NZ uint8, bits 0-2 AO, bits 3-5 talus, bits 6-7 flow
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

const BASE_TMP = '.arena-baseline-worldLayout.ts';
const BASE_MJS = '.arena-baseline.mjs';
execSync(`git show afbee70:src/world/worldLayout.ts > ${BASE_TMP}`);
await build({ entryPoints: [BASE_TMP], bundle: true, format: 'esm', outfile: BASE_MJS, platform: 'node', logLevel: 'silent' });
const BASE = await import(`../${BASE_MJS}`);
const baseH = BASE.terrainHeightAt;

// --------------------------------------------------------------- helpers
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth01 = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };
const lerp = (a, b, t) => a + (b - a) * t;
const vnoise = (x, z) => {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v) * 2 - 1;
};
function mulberry32(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Catmull-Rom 1-D interpolation over [t, v] keys, clamped to segment range. */
function cr1(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  const p1 = keys[i], p2 = keys[i + 1];
  const p0 = keys[Math.max(0, i - 1)], p3 = keys[Math.min(keys.length - 1, i + 2)];
  const u = (t - p1[0]) / (p2[0] - p1[0]);
  const u2 = u * u, u3 = u2 * u;
  const v = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
  const lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
  return Math.min(hi, Math.max(lo, v));
}
/** Distance/parameter to a polyline: returns [dist, s01 along whole polyline]. */
function polyDist(pts, x, z) {
  let best = Infinity, bestS = 0, acc = 0;
  const lens = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    lens.push(l); total += l;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = Math.min(1, Math.max(0, t));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) { best = d; bestS = (acc + lens[i] * t) / total; }
    acc += lens[i];
  }
  return [best, bestS];
}

// --------------------------------------------------------------- grid
const X0 = -360, X1 = 360, Z_SOUTH = 60, Z_NORTH = -520, STEP = 2;
const NX = Math.round((X1 - X0) / STEP) + 1;
const NZ = Math.round((Z_SOUTH - Z_NORTH) / STEP) + 1;
const N = NX * NZ;
const at = (ix, iz) => iz * NX + ix;
const B = new Float32Array(N);
for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) B[at(ix, iz)] = baseH(X0 + ix * STEP, Z_SOUTH - iz * STEP);

// --------------------------------------------------------------- design tables
// Crest distance / height above the valley floor per side, keyed by
// distance north from the portal. The east wall is systematically
// higher and narrower (steeper) than the west — the valley is NOT
// a mirror-symmetric U.
const CREST_DIST_E = [[0, 118], [70, 132], [140, 148], [210, 136], [290, 152], [370, 138], [450, 155], [520, 190]];
const CREST_DIST_W = [[0, 148], [70, 168], [140, 182], [210, 208], [290, 178], [370, 196], [450, 188], [520, 225]];
const CREST_H_E = [[0, 19], [70, 29], [140, 43], [210, 56], [290, 50], [360, 63], [440, 57], [520, 70]];
const CREST_H_W = [[0, 15], [70, 23], [140, 35], [210, 41], [290, 47], [360, 43], [440, 58], [520, 66]];
// Cross-section shape: floor -> talus apron -> cliff band (with a
// ledge break) -> shoulder -> crest (t=1) -> back slope descending
// to an outer shoulder. The crest-then-descend shape is what makes
// a ridgeline instead of the old ever-rising dome.
const PROF_E = [[0, 0], [0.05, 0.015], [0.13, 0.06], [0.20, 0.16], [0.27, 0.34], [0.34, 0.55], [0.38, 0.60], [0.46, 0.70], [0.62, 0.86], [0.82, 0.96], [1.0, 1.0], [1.3, 0.90], [1.9, 0.74], [3.2, 0.60]];
const PROF_W = [[0, 0], [0.07, 0.02], [0.18, 0.08], [0.28, 0.18], [0.40, 0.34], [0.52, 0.52], [0.60, 0.58], [0.72, 0.72], [0.88, 0.90], [1.0, 1.0], [1.35, 0.92], [2.0, 0.78], [3.2, 0.64]];

// Connected spur ridges (wall -> valley toe), replacing the old
// isolated elliptical bumps with arms that attach to the walls.
const SPURS = [
  { pts: [[-168, -100], [-98, -138], [-46, -162]], h0: 15, h1: 3, w0: 24, w1: 46 },
  { pts: [[-188, -228], [-112, -258], [-56, -286]], h0: 17, h1: 3.5, w0: 28, w1: 54 },
  { pts: [[-128, -408], [-74, -372], [-40, -338]], h0: 16, h1: 3, w0: 26, w1: 48 },
  { pts: [[148, -182], [96, -212], [58, -230]], h0: 18, h1: 3, w0: 25, w1: 45 },
  { pts: [[138, -328], [92, -352], [60, -370]], h0: 16, h1: 3, w0: 25, w1: 46 },
  { pts: [[122, -92], [82, -118], [54, -136]], h0: 12, h1: 2.5, w0: 22, w1: 40 },
];
// Tributary gully networks with alluvial fans at their mouths.
const GULLIES = [
  { pts: [[-152, -58], [-106, -92], [-64, -118]], fanH: 1.5, fanR: 18 },
  { pts: [[-178, -168], [-122, -192], [-72, -214]], fanH: 1.9, fanR: 22 },
  { pts: [[-192, -282], [-132, -304], [-78, -318]], fanH: 1.7, fanR: 22 },
  { pts: [[-162, -392], [-116, -402], [-72, -392]], fanH: 1.5, fanR: 20 },
  { pts: [[-150, -455], [-112, -438], [-78, -420]], fanH: 1.4, fanR: 18 },
  { pts: [[152, -148], [106, -174], [64, -202]], fanH: 1.5, fanR: 18 },
  { pts: [[142, -282], [100, -306], [62, -326]], fanH: 1.7, fanR: 20 },
  { pts: [[128, -402], [94, -416], [64, -404]], fanH: 1.5, fanR: 18 },
];

const A = new Float32Array(N);
const GULLY = new Float32Array(N);
for (let iz = 0; iz < NZ; iz++) {
  for (let ix = 0; ix < NX; ix++) {
    const x = X0 + ix * STEP, z = Z_SOUTH - iz * STEP, i = at(ix, iz);
    const north = -z;
    const axisX = BASE.riverCenterX(z);
    const u = x - axisX;
    const east = u >= 0;
    const floor = BASE.waterLevelAt(z) + 1.25;
    const cdTable = east ? CREST_DIST_E : CREST_DIST_W;
    const chTable = east ? CREST_H_E : CREST_H_W;
    const prof = east ? PROF_E : PROF_W;
    const ph = east ? 1.7 : 4.9;
    const cd = cr1(cdTable, north) * (1 + 0.07 * Math.sin(north * 0.013 + ph));
    const ch = cr1(chTable, north) * (1 + 0.09 * Math.sin(north * 0.017 + ph * 2.3) + 0.05 * vnoise(north * 0.007 + ph, east ? 3.1 : -1.7));
    const t = Math.abs(u) / cd;
    // Phase 08 correction: waver the cross-section along the valley so
    // cliff bands segment into buttresses instead of a uniform curtain.
    const tEff = t * (1 + 0.16 * (vnoise(north * 0.02 + ph, u * 0.008 + 1.3) - 0.5) * 2);
    let h = floor + ch * cr1(prof, tEff);
    // Vertical ribs/grooves carved into the cliff band (t ~0.18-0.42).
    const bandMask = smooth01((t - 0.16) / 0.08) * (1 - smooth01((t - 0.40) / 0.10));
    if (bandMask > 0.002) {
      h += bandMask * ch * 0.09 * (vnoise(north * 0.055 + ph * 3.1, u * 0.02 - 4.2) - 0.5) * 2;
    }
    // West floodplain terrace tread (old shoreline bench).
    if (u < 0) {
      const bench = smooth01((-u - 38) / 8) * (1 - smooth01((-u - 85) / 25)) * (1 - smooth01((t - 0.16) / 0.1));
      h += 1.1 * bench;
    }
    // Headwall: lobate front, soft-stepped rise, gate notch lowered.
    const frontZ = -392 - 58 * smooth01((Math.abs(x - 6) - 36) / 180) + 16 * vnoise(x * 0.008 + 3.3, 7.7);
    const hwT = smooth01((frontZ - z) / 70);
    if (hwT > 0) {
      const terr = (Math.floor(hwT * 4) + smooth01((hwT * 4) % 1)) / 4;
      const hwH = 40 + 16 * smooth01((Math.abs(x) - 70) / 220) - 24 * (1 - smooth01((Math.abs(x - 34) - 9) / 30));
      h += hwH * lerp(hwT, terr, 0.45);
    }
    // Spur ridges (additive arms).
    for (let spi = 0; spi < SPURS.length; spi++) {
      const sp = SPURS[spi];
      const [d, s] = polyDist(sp.pts, x, z);
      const w = lerp(sp.w0, sp.w1, s);
      if (d < w * 2.2) {
        const cross = Math.exp(-((d / w) * (d / w)) * 1.8);
        const wob = 1 + 0.35 * (vnoise(x * 0.018 + spi * 7.3, z * 0.018 - spi * 3.9) - 0.5) * 2;
        h += lerp(sp.h0, sp.h1, Math.pow(s, 0.85)) * cross * wob;
      }
    }
    // Tributary gullies (carve) + flow mask.
    let gullyMask = 0;
    for (const g of GULLIES) {
      const [d, s] = polyDist(g.pts, x, z);
      const w = 7 + 12 * s;
      if (d < w * 2.4) {
        const depth = (2.6 + 4.6 * s) * Math.exp(-((d / w) * (d / w)) * 1.6);
        h -= depth;
        gullyMask = Math.max(gullyMask, Math.exp(-((d / w) * (d / w)) * 1.6) * smooth01((2 + 3.4 * s) / 5));
      }
    }
    GULLY[i] = gullyMask;
    // Alluvial fans at gully mouths (raise only near-floor cells).
    for (const g of GULLIES) {
      const tip = g.pts[g.pts.length - 1];
      const d = Math.hypot(x - tip[0], z - tip[1]);
      if (d < g.fanR * 1.6) {
        const target = floor + g.fanH * Math.exp(-((d / g.fanR) * (d / g.fanR)));
        if (target > h) h = target;
      }
    }
    if (h < floor - 0.9) h = floor - 0.9;
    A[i] = h;
  }
}

// --------------------------------------------------------------- subordinate detail (walls only)
function gradientMag(H, ix, iz) {
  const l = H[at(Math.max(0, ix - 1), iz)], r = H[at(Math.min(NX - 1, ix + 1), iz)];
  const u = H[at(ix, Math.max(0, iz - 1))], d = H[at(ix, Math.min(NZ - 1, iz + 1))];
  return Math.hypot((r - l) / (2 * STEP), (d - u) / (2 * STEP));
}
for (let iz = 0; iz < NZ; iz++) {
  for (let ix = 0; ix < NX; ix++) {
    const x = X0 + ix * STEP, z = Z_SOUTH - iz * STEP, i = at(ix, iz);
    const slope = gradientMag(A, ix, iz);
    const mask = smooth01((slope - 0.16) / 0.4) * (1 - smooth01((slope - 1.7) / 0.6));
    if (mask <= 0.002) continue;
    const wx = x + 8 * vnoise(x * 0.009 + 5.1, z * 0.009 - 2.4);
    const wz = z + 8 * vnoise(x * 0.009 - 3.8, z * 0.009 + 6.2);
    const r1 = Math.pow(1 - Math.abs(vnoise(wx * 0.016 + 2.2, wz * 0.016 - 5.5)), 1.7);
    const r2 = Math.pow(1 - Math.abs(vnoise(wx * 0.045 - 7.9, wz * 0.045 + 1.1)), 2.0);
    const r3 = Math.pow(1 - Math.abs(vnoise(wx * 0.028 + 9.4, wz * 0.028 - 6.6)), 1.8);
    A[i] += mask * ((r1 - 0.45) * 2.2 + (r2 - 0.42) * 1.2 + (r3 - 0.45) * 1.1);
  }
}

// --------------------------------------------------------------- erosion refinement
function thermal(H, iterations, talus) {
  const delta = new Float32Array(N);
  for (let it = 0; it < iterations; it++) {
    delta.fill(0);
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const i = at(ix, iz), h = H[i];
      const nb = [];
      if (ix > 0) nb.push(i - 1);
      if (ix < NX - 1) nb.push(i + 1);
      if (iz > 0) nb.push(i - NX);
      if (iz < NZ - 1) nb.push(i + NX);
      for (const j of nb) {
        const d = h - H[j];
        if (d > talus) { const m = (d - talus) * 0.25; delta[i] -= m; delta[j] += m; }
      }
    }
    for (let i = 0; i < N; i++) H[i] += delta[i];
  }
}
function heightAt(H, gx, gz) {
  const x0 = Math.max(0, Math.min(NX - 2, Math.floor(gx))), z0 = Math.max(0, Math.min(NZ - 2, Math.floor(gz)));
  const fx = clamp01(gx - x0), fz = clamp01(gz - z0), i = at(x0, z0);
  return lerp(lerp(H[i], H[i + 1], fx), lerp(H[i + NX], H[i + NX + 1], fx), fz);
}
function splat(H, gx, gz, amount) {
  const x0 = Math.max(0, Math.min(NX - 2, Math.floor(gx))), z0 = Math.max(0, Math.min(NZ - 2, Math.floor(gz)));
  const fx = clamp01(gx - x0), fz = clamp01(gz - z0), i = at(x0, z0);
  H[i] += amount * (1 - fx) * (1 - fz);
  H[i + 1] += amount * fx * (1 - fz);
  H[i + NX] += amount * (1 - fx) * fz;
  H[i + NX + 1] += amount * fx * fz;
}
function hydraulics(H, droplets, rand) {
  const inertia = 0.08, capacityFactor = 3.0, minCapacity = 0.005, maxCapacity = 0.4;
  const erodeRate = 0.3, depositRate = 0.35, gravity = 0.8, lifetime = 32;
  const maxErodeStep = 0.06, speedCap = 2.5;
  for (let d = 0; d < droplets; d++) {
    let px = rand() * (NX - 2) + 1, pz = rand() * (NZ - 2) + 1;
    let dx = 0, dz = 0, speed = 1, water = 1, sediment = 0;
    for (let step = 0; step < lifetime; step++) {
      if (px < 1 || px > NX - 2 || pz < 1 || pz > NZ - 2) break;
      const hOld = heightAt(H, px, pz);
      const gradX = heightAt(H, px + 1, pz) - heightAt(H, px - 1, pz);
      const gradZ = heightAt(H, px, pz + 1) - heightAt(H, px, pz - 1);
      dx = dx * inertia - gradX * (1 - inertia);
      dz = dz * inertia - gradZ * (1 - inertia);
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) { const a = rand() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); }
      else { dx /= len; dz /= len; }
      px += dx; pz += dz;
      if (px < 1 || px > NX - 2 || pz < 1 || pz > NZ - 2) break;
      const hNew = heightAt(H, px, pz);
      const dh = hNew - hOld;
      const capacity = Math.min(Math.max(-dh * speed * water * capacityFactor, minCapacity), maxCapacity);
      if (sediment > capacity || dh > 0) {
        const amount = dh > 0 ? Math.min(dh, sediment) : (sediment - capacity) * depositRate;
        sediment -= amount;
        splat(H, px, pz, amount);
      } else {
        const amount = Math.min((capacity - sediment) * erodeRate, maxErodeStep, Math.max(-dh, 0));
        sediment += amount;
        splat(H, px, pz, -amount);
      }
      speed = Math.min(Math.sqrt(Math.max(0, speed * speed + (-dh) * gravity)), speedCap);
      water *= 0.99;
    }
  }
}
thermal(A, 40, 2.3);
hydraulics(A, 60000, mulberry32(20261227));
thermal(A, 25, 2.1);
{
  const S = Float32Array.from(A);
  for (let iz = 1; iz < NZ - 1; iz++) for (let ix = 1; ix < NX - 1; ix++) {
    const i = at(ix, iz);
    A[i] = S[i] * 0.8 + (S[i - 1] + S[i + 1] + S[i - NX] + S[i + NX]) * 0.05;
  }
}

// --------------------------------------------------------------- constraints (blend to baseline)
const F = new Float32Array(N);
const KEEP = new Float32Array(N);
let corridorMax = 0;
for (let iz = 0; iz < NZ; iz++) {
  for (let ix = 0; ix < NX; ix++) {
    const x = X0 + ix * STEP, z = Z_SOUTH - iz * STEP, i = at(ix, iz);
    let keep = 1;
    keep *= smooth01((Math.hypot(x, z) - 28) / 42); // portal disc
    const pd = Math.abs(x - BASE.pathCenterX(z));
    keep *= smooth01((pd - 9) / 15); // trail / camera corridor
    if (z < -14) {
      const rd = Math.abs(x - BASE.riverCenterX(z));
      keep *= smooth01((rd - BASE.riverHalfWidthAt(z) - 5) / 13); // channel + banks
      if (B[i] < BASE.waterYAt(z) + 0.5) keep *= 0.3; // bed + waterline band
    }
    const gd = Math.hypot(x - 34, z + 438);
    keep *= 1 - 0.75 * (1 - smooth01(gd / 30)); // gate approach extra care
    const db = Math.min(x - X0, X1 - x, Z_SOUTH - z, z - Z_NORTH);
    keep *= smooth01(db / 30); // grid borders -> baseline
    KEEP[i] = keep;
    F[i] = lerp(B[i], A[i], keep);
    if (pd < 8) corridorMax = Math.max(corridorMax, Math.abs(F[i] - B[i]));
  }
}

// --------------------------------------------------------------- material channels (packed)
const AO = new Float32Array(N);
const TALUS = new Float32Array(N);
const FLOW = new Float32Array(N);
for (let iz = 0; iz < NZ; iz++) {
  for (let ix = 0; ix < NX; ix++) {
    const i = at(ix, iz);
    const slope = gradientMag(F, ix, iz);
    const avg = (F[at(Math.max(0, ix - 1), iz)] + F[at(Math.min(NX - 1, ix + 1), iz)] + F[at(ix, Math.max(0, iz - 1))] + F[at(ix, Math.min(NZ - 1, iz + 1))]) / 4;
    const conc = avg - F[i];
    AO[i] = Math.min(1, Math.max(0.5, 1 - Math.max(0, conc) * 0.5 - Math.max(0, slope - 1.2) * 0.05));
    TALUS[i] = smooth01((slope - 0.28) / 0.25) * (1 - smooth01((slope - 0.85) / 0.4)) * (1 - GULLY[i]) * KEEP[i];
    FLOW[i] = Math.min(1, GULLY[i] * 1.15 + Math.max(0, conc) * 0.3) * KEEP[i];
  }
}
{
  const S = Float32Array.from(AO);
  for (let iz = 1; iz < NZ - 1; iz++) for (let ix = 1; ix < NX - 1; ix++) {
    const i = at(ix, iz);
    AO[i] = S[i] * 0.6 + (S[i - 1] + S[i + 1] + S[i - NX] + S[i + NX]) * 0.1;
  }
}

// --------------------------------------------------------------- stats + encode
const diffs = [];
let hMin = Infinity, hMax = -Infinity;
for (let i = 0; i < N; i++) { diffs.push(Math.abs(F[i] - B[i])); hMin = Math.min(hMin, F[i]); hMax = Math.max(hMax, F[i]); }
diffs.sort((a, b) => a - b);
const sampleF = (x, z) => {
  const gx = (x - X0) / STEP, gz = (Z_SOUTH - z) / STEP;
  return heightAt(F, gx, gz);
};
console.log(`grid ${NX}x${NZ} heights [${hMin.toFixed(1)}, ${hMax.toFixed(1)}]`);
console.log(`|F-B|: mean=${(diffs.reduce((s, v) => s + v, 0) / N).toFixed(2)} p50=${diffs[Math.floor(N * 0.5)].toFixed(2)} p90=${diffs[Math.floor(N * 0.9)].toFixed(2)} p99=${diffs[Math.floor(N * 0.99)].toFixed(2)} max=${diffs[N - 1].toFixed(2)}`);
console.log(`corridor(pd<8) node max|dh|=${corridorMax.toFixed(3)} (expect 0)`);
console.log(`samples: crestW(-170,-220)=${sampleF(-170, -220).toFixed(1)} crestE(150,-220)=${sampleF(150, -220).toFixed(1)} spurW2(-112,-258)=${sampleF(-112, -258).toFixed(1)} gullyG2(-122,-192)=${sampleF(-122, -192).toFixed(1)} beside=${sampleF(-104, -192).toFixed(1)} headwall(0,-430)=${sampleF(0, -430).toFixed(1)} gate(34,-438)=${sampleF(34, -438).toFixed(1)} floorW(-60,-220)=${sampleF(-60, -220).toFixed(1)} baseGate=${baseH(34, -438).toFixed(1)}`);

const bytes = new Uint8Array(N * 3);
const dv = new DataView(bytes.buffer);
for (let i = 0; i < N; i++) {
  const v = Math.max(0, Math.min(65535, Math.round((F[i] + 20) * 100)));
  dv.setUint16(i * 2, v, true);
  const aoQ = Math.round(((AO[i] - 0.5) / 0.5) * 7);
  const talQ = Math.round(clamp01(TALUS[i]) * 7);
  const flowQ = Math.round(clamp01(FLOW[i]) * 3);
  bytes[N * 2 + i] = (aoQ & 7) | ((talQ & 7) << 3) | ((flowQ & 3) << 6);
}
mkdirSync('public/terrain', { recursive: true });
writeFileSync('public/terrain/valley-heightfield.bin', bytes);
console.log(`wrote public/terrain/valley-heightfield.bin (${bytes.length} bytes)`);
rmSync(BASE_TMP, { force: true });
rmSync(BASE_MJS, { force: true });
