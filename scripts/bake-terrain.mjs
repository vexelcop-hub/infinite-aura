// Phase 08 / M1 — offline baked terrain detail pass (proof-of-concept).
//
// Samples the EXISTING analytic terrainHeightAt (unchanged at runtime:
// cameras, vegetation grounding and probes keep querying it) on a
// 2048² grid over the full world extent, applies a light thermal
// erosion + damped detail-noise pass, and bakes three world-space
// texture maps the terrain shader blends under its photo textures:
//   bake-splat  (RGBA: grass / soil / rock / scree masks, ~1.5 m texels)
//   bake-normal (RGB: world-space normals of the eroded+detail field)
//   bake-ao     (R: curvature AO · G: macro albedo multiplier · B: 0.5)
//
// Runtime contract (WorldScene terrain material):
//   bakeUV = (worldXZ - (-880, -3060)) / (1800, 3380), textures flipY=false,
//   PNG row 0 = zMin. Macro channel: multiplier = 0.80 + 0.35 * G.
//
// Run: node scripts/bake-terrain.mjs   (uses esbuild from node_modules
// to bundle the TS layout module; outputs to public/textures/terrain-bake/)
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

globalThis.self = globalThis;
globalThis.window = globalThis;
globalThis.document = globalThis.document ?? {
  createElement: () => ({ getContext: () => null, style: {} }),
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const bundlePath = join(ROOT, '.arena-bake-bundle.mjs');
execFileSync(
  join(ROOT, 'node_modules/.bin/esbuild'),
  [join(ROOT, 'src/world/worldLayout.ts'), '--bundle', '--format=esm', '--platform=node', `--outfile=${bundlePath}`],
  { stdio: 'inherit' },
);
const WL = await import(bundlePath);
const { terrainHeightAt, terrainSplatWeights, pathCenterX, waterYAt, greatWaterLevelAt } = WL;

// ---------- atlas extent (must match WorldScene shader constants) ----------
const X0 = -880, X1 = 920, Z0 = -3060, Z1 = 320;
const W = 2048, H = 2048;
const DX = (X1 - X0) / W, DZ = (Z1 - Z0) / H;
const N = W * H;
const idx = (x, y) => y * W + x;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

// deterministic value noise (own hash; independent of runtime vnoise)
function hash2(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; // 0..1
}

// ---------- 1. base heights + splat ----------
console.log('sampling heights + splat…');
const base = new Float32Array(N);
const splat = new Float32Array(N * 4);
for (let r = 0; r < H; r++) {
  const z = Z0 + ((r + 0.5) / H) * (Z1 - Z0);
  for (let c = 0; c < W; c++) {
    const x = X0 + ((c + 0.5) / W) * (X1 - X0);
    const i = idx(c, r);
    base[i] = terrainHeightAt(x, z);
    const s = terrainSplatWeights(x, z);
    splat[i * 4] = s.grass; splat[i * 4 + 1] = s.soil; splat[i * 4 + 2] = s.rock; splat[i * 4 + 3] = s.scree;
  }
  if (r % 512 === 0) console.log(`  row ${r}/${H}`);
}

// ---------- 2. thermal erosion (3 iterations, talus-limited) ----------
console.log('thermal erosion…');
const ero = Float32Array.from(base);
const talus = 1.1; // max drop per texel-step before material moves
for (let iter = 0; iter < 3; iter++) {
  const delta = new Float32Array(N);
  for (let r = 1; r < H - 1; r++) {
    for (let c = 1; c < W - 1; c++) {
      const i = idx(c, r);
      const h = ero[i];
      const nb = [ero[i - 1], ero[i + 1], ero[i - W], ero[i + W]];
      for (const nh of nb) {
        const d = h - nh;
        if (d > talus) delta[i] -= (d - talus) * 0.18;
        else if (d < -talus) delta[i] += (-d - talus) * 0.18;
      }
    }
  }
  for (let i = 0; i < N; i++) ero[i] += delta[i];
}

// ---------- 3. damped detail noise ----------
console.log('detail noise…');
const detailH = new Float32Array(N);
for (let r = 0; r < H; r++) {
  const z = Z0 + ((r + 0.5) / H) * (Z1 - Z0);
  const level = z < -14 ? (z > -760 ? waterYAt(z) : greatWaterLevelAt(z)) : -1e9;
  for (let c = 0; c < W; c++) {
    const x = X0 + ((c + 0.5) / W) * (X1 - X0);
    const i = idx(c, r);
    // damping: route corridor stays calm, waterline settles, portal apron flat
    let damp = 1;
    if (z < -20) {
      const pd = Math.abs(x - pathCenterX(z));
      damp = Math.min(damp, 0.12 + 0.88 * smooth((pd - 3.5) / 9));
    }
    if (z < -14) {
      const above = base[i] - level;
      damp = Math.min(damp, 0.25 + 0.75 * smooth((above - 0.2) / 2.6));
    }
    const rSite = Math.hypot(x, z);
    damp = Math.min(damp, 0.15 + 0.85 * smooth((rSite - 26) / 22));
    const wx = x, wz = z;
    const n =
      (vnoise(wx * 0.34, wz * 0.34) - 0.5) * 0.22 +      // ~3 m
      (vnoise(wx * 0.11 + 7.3, wz * 0.11 - 2.1) - 0.5) * 0.55 + // ~9 m
      (vnoise(wx * 0.037 - 4.2, wz * 0.037 + 9.8) - 0.5) * 1.1; // ~27 m
    detailH[i] = ero[i] + n * damp;
  }
}

// ---------- 4. normals + slope from final field ----------
console.log('normals…');
const normalRGB = new Uint8Array(N * 3);
const slopeMag = new Float32Array(N);
for (let r = 0; r < H; r++) {
  for (let c = 0; c < W; c++) {
    const i = idx(c, r);
    const hl = detailH[idx(Math.max(0, c - 1), r)], hr = detailH[idx(Math.min(W - 1, c + 1), r)];
    const hu = detailH[idx(c, Math.max(0, r - 1))], hd = detailH[idx(c, Math.min(H - 1, r + 1))];
    const gx = (hr - hl) / (2 * DX), gz = (hd - hu) / (2 * DZ);
    const inv = 1 / Math.hypot(gx, 1, gz);
    normalRGB[i * 3] = Math.round(clamp01((-gx * inv) * 0.5 + 0.5) * 255);
    normalRGB[i * 3 + 1] = Math.round(clamp01((1 * inv) * 0.5 + 0.5) * 255);
    normalRGB[i * 3 + 2] = Math.round(clamp01((-gz * inv) * 0.5 + 0.5) * 255);
    slopeMag[i] = Math.hypot(gx, gz);
  }
}

// ---------- 5. splat rock reinforcement on eroded steep faces ----------
for (let i = 0; i < N; i++) {
  const steep = smooth((slopeMag[i] - 0.85) / 0.7);
  if (steep > 0.001) {
    let g = splat[i * 4], s = splat[i * 4 + 1], rk = Math.min(1, splat[i * 4 + 2] + steep * 0.4), sc = splat[i * 4 + 3];
    const sum = g + s + rk + sc || 1;
    splat[i * 4] = g / sum; splat[i * 4 + 1] = s / sum; splat[i * 4 + 2] = rk / sum; splat[i * 4 + 3] = sc / sum;
  }
}

// ---------- 6. AO (multi-scale horizon softening) + macro variation ----------
function boxBlur(src, radius) {
  // separable sliding-window box blur, two iterations (approx gaussian)
  let cur = Float32Array.from(src);
  const tmp = new Float32Array(N);
  const out = new Float32Array(N);
  const win = radius * 2 + 1;
  const cl = (v, m) => Math.min(m - 1, Math.max(0, v));
  for (let iter = 0; iter < 2; iter++) {
    // horizontal: cur -> tmp
    for (let r = 0; r < H; r++) {
      let acc = 0;
      for (let c = -radius; c <= radius; c++) acc += cur[idx(cl(c, W), r)];
      for (let c = 0; c < W; c++) {
        tmp[idx(c, r)] = acc / win;
        acc += cur[idx(cl(c + radius + 1, W), r)] - cur[idx(cl(c - radius, W), r)];
      }
    }
    // vertical: tmp -> out
    for (let c = 0; c < W; c++) {
      let acc = 0;
      for (let r = -radius; r <= radius; r++) acc += tmp[idx(c, cl(r, H))];
      for (let r = 0; r < H; r++) {
        out[idx(c, r)] = acc / win;
        acc += tmp[idx(c, cl(r + radius + 1, H))] - tmp[idx(c, cl(r - radius, H))];
      }
    }
    cur.set(out);
  }
  return cur;
}
console.log('AO blurs…');
const blurS = boxBlur(detailH, 3);
const blurL = boxBlur(detailH, 18);
const aoMacro = new Uint8Array(N * 4);
for (let r = 0; r < H; r++) {
  const z = Z0 + ((r + 0.5) / H) * (Z1 - Z0);
  for (let c = 0; c < W; c++) {
    const x = X0 + ((c + 0.5) / W) * (X1 - X0);
    const i = idx(c, r);
    const h = detailH[i];
    let ao = 1 - 0.30 * clamp01((blurS[i] - h) / 2.0) - 0.26 * clamp01((blurL[i] - h) / 6.0);
    ao = clamp01(ao);
    ao = Math.max(0.52, ao);
    const macro =
      0.5 * vnoise(x * 0.011 + 3.7, z * 0.011 - 8.2) +
      0.32 * vnoise(x * 0.043 - 6.1, z * 0.043 + 1.9) +
      0.18 * vnoise(x * 0.13 + 11.0, z * 0.13 + 4.4); // 0..1
    const macroMul = 0.84 + macro * 0.3; // 0.84..1.14
    aoMacro[i * 4] = Math.round(ao * 255);
    aoMacro[i * 4 + 1] = Math.round(clamp01((macroMul - 0.80) / 0.35) * 255);
    aoMacro[i * 4 + 2] = 128;
    aoMacro[i * 4 + 3] = 255;
  }
}

// ---------- 7. PNG encode (minimal, no deps) ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, channels, pixels) {
  const raw = Buffer.alloc(h * (1 + w * channels));
  for (let r = 0; r < h; r++) {
    raw[r * (1 + w * channels)] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + r * w * channels, w * channels)
      .copy(raw, r * (1 + w * channels) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = channels === 4 ? 6 : 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function downsample2(src, channels, renormalizeNormal = false) {
  const w2 = W >> 1, h2 = H >> 1;
  const out = new Uint8Array(w2 * h2 * channels);
  for (let r = 0; r < h2; r++) {
    for (let c = 0; c < w2; c++) {
      const si = ((r * 2) * W + c * 2) * channels;
      const di = (r * w2 + c) * channels;
      for (let ch = 0; ch < channels; ch++) {
        out[di + ch] = Math.round(
          (src[si + ch] + src[si + channels + ch] + src[si + W * channels + ch] + src[si + (W + 1) * channels + ch]) / 4,
        );
      }
      if (renormalizeNormal) {
        let vx = out[di] / 127.5 - 1, vy = out[di + 1] / 127.5 - 1, vz = out[di + 2] / 127.5 - 1;
        const l = Math.hypot(vx, vy, vz) || 1;
        vx /= l; vy /= l; vz /= l;
        out[di] = Math.round((vx + 1) * 127.5);
        out[di + 1] = Math.round((vy + 1) * 127.5);
        out[di + 2] = Math.round((vz + 1) * 127.5);
      }
    }
  }
  return { w: w2, h: h2, data: out };
}

const splatBytes = new Uint8Array(N * 4);
for (let i = 0; i < N * 4; i++) splatBytes[i] = Math.round(clamp01(splat[i]) * 255);

const outDir = join(ROOT, 'public/textures/terrain-bake');
mkdirSync(outDir, { recursive: true });
function emit(name, channels, data, w, h) {
  const png = encodePNG(w, h, channels, data);
  writeFileSync(join(outDir, name), png);
  console.log(`  ${name}: ${(png.length / 1024 / 1024).toFixed(2)} MB`);
}
console.log('encoding…');
emit('bake-splat-2k.png', 4, splatBytes, W, H);
emit('bake-normal-2k.png', 3, normalRGB, W, H);
emit('bake-ao-2k.png', 4, aoMacro, W, H);
const s1 = downsample2(splatBytes, 4);
const n1 = downsample2(normalRGB, 3, true);
const a1 = downsample2(aoMacro, 4);
emit('bake-splat-1k.png', 4, s1.data, s1.w, s1.h);
emit('bake-normal-1k.png', 3, n1.data, n1.w, n1.h);
emit('bake-ao-1k.png', 4, a1.data, a1.w, a1.h);
console.log('bake complete →', outDir);
