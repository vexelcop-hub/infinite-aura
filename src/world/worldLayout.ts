import * as THREE from 'three';

/**
 * THE IMPOSSIBLE PORTAL + THE VALLEY — layout mathematics for the
 * `#/world-preview` experience (`/world-preview` route).
 *
 * Pure, deterministic geography shared by WorldScene (rendering) and its
 * unit tests: the valley heightfield, the winding river/lake, the
 * portal's dimensions/transform, the sun/sky alignment and the two
 * scroll chapters — Arrival → Reveal → Approach → Crossing → First
 * Reveal (the opening, preserved from M02/M05), The Valley (M06:
 * river/lake basin, terraced spurs, headwall, forest-gate threshold)
 * and The Forest (M07: grove, saddle, passage, high clearing). No
 * scene graph, no DOM — everything here can be verified
 * headlessly.
 *
 * Geography: a north–south valley. The portal stands at the origin on a
 * flattened architectural site, turned −0.16 rad against the valley axis
 * (the "impossible" skew). The camera journey travels south→north
 * (+z → −z), threads the portal passage, continues up the valley (the
 * river widens into a lake basin between rocky spurs, the floor climbs
 * terraces beneath a high headwall) through the forested gate-notch,
 * and ends the M07 Forest chapter in a high clearing facing the great
 * water body of M08 — a vast basin with islands and far shores, whose
 * eastern promontory route climbs into the M09 Heights: a high massif
 * whose switchback trail passes the Sky Stair landmark on the eastern
 * shoulder and ends at a high pass gazing toward the future Destination.
 */

/** Scroll fractions at which chapters end/begin: opening → valley →
 *  forest → water → heights → destination. Chapter budgets
 *  (desktop): opening 640vh, valley 640vh, forest 560vh, water 620vh,
 *  heights 660vh, destination 700vh of a 3820vh spacer (mobile
 *  mirrors at 4520vh). Prior chapters keep M01–M09 absolute pacing. */
export const OPENING_END_U = 0.168;
export const VALLEY_END_U = 0.335;
export const FOREST_END_U = 0.482;
export const WATER_END_U = 0.644;
export const HEIGHTS_END_U = 0.817;

export const SITE_H = -0.7;

export const PORTAL = {
  /** Yaw of the whole structure against the valley axis. */
  rotY: -0.16,
  /** Passage depth (extrusion), metres. */
  depth: 7,
  /** Half opening width at the threshold. */
  openingHalfWidth: 8.5,
  /** Pylon peaks (asymmetric by design; M02 sculpted silhouettes). */
  leftTop: 34.5,
  rightTop: 26.5,
  /** Highest point of the lintel plate itself. */
  lintelTop: 33.5,
  /** Eastern blade tip of the lintel — a long tapering cantilever well
   *  beyond the right pylon, the structure's signature gesture. */
  bladeTipX: 25,
  /** Swept fin rising from the lintel's west end — overall apex. */
  finTop: 41,
} as const;

/** World position of a portal-local point (group at origin, y = SITE_H). */
export function portalLocalToWorld(x: number, y: number, z: number): THREE.Vector3 {
  const c = Math.cos(PORTAL.rotY);
  const s = Math.sin(PORTAL.rotY);
  return new THREE.Vector3(x * c + z * s, SITE_H + y, -x * s + z * c);
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Deterministic value noise (same hash family as the main portal). */
function vnoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const hash = (a: number, b: number) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v) * 2 - 1;
}

/** River centreline x as a function of z (exists for z < −14, beyond the portal). */
export function riverCenterX(z: number): number {
  return 10 * Math.sin(z * 0.012 + 1.3) + 6 * Math.sin(z * 0.031 + 0.7);
}

/** M06 valley landmarks (shared by terrain, water, path and camera). */
export const VALLEY = {
  lakeCenterZ: -222,
  forestGateX: 34,
  forestGateZ: -438,
} as const;

/** 0..1 envelope of the lake basin along z (wide water between rocky spurs). */
export function valleyLakeBandAt(z: number): number {
  const d = -z;
  return smooth((d - 182) / 34) * (1 - smooth((d - 258) / 34));
}

/** Half-width of the water surface: a narrow river ribbon that opens into the lake. */
export function riverHalfWidthAt(z: number): number {
  return 3.6 + 8.9 * valleyLakeBandAt(z);
}

/** Gradual descent of the valley floor from the portal site toward the headwall. */
export function valleyFloorDropAt(z: number): number {
  return smooth((-z - 45) / 260) * 2.6;
}

/** Longitudinal water level (smooth profile; the lake band flattens slightly). */
export function waterLevelAt(z: number): number {
  return SITE_H - valleyFloorDropAt(z) - 0.55 - 0.12 * valleyLakeBandAt(z);
}

/** Finite-support shoulder/spur bump (1 at centre, 0 at the elliptical rim). */
function spur(x: number, z: number, cx: number, cz: number, rx: number, rz: number, amp: number): number {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= 1) return 0;
  const t = 1 - d2;
  return amp * t * t;
}

/**
 * Valley heightfield. Flattened at the portal site; beyond it, a wide
 * U-shaped valley: floor descending northward, walls that breathe around
 * the lake basin, rocky spurs/terraces jutting in from alternating sides
 * (the S-curve sightlines of the reveal), a high northern headwall with
 * one low forested gate-notch, and a carved river/lake channel.
 */
export function terrainHeightAt(x: number, z: number): number {
  const ax = Math.abs(x);
  const north = -z;
  const lake = valleyLakeBandAt(z);
  // Valley PoC window: every heightfield change below is multiplied by
  // valleyT, which is exactly 0 outside north ∈ (4, 502) — so the
  // opening site, forest, water, heights and destination heights are
  // bit-identical to the signed-off baseline.
  const valleyT = smooth((north - 4) / 46) * (1 - smooth((north - 438) / 64));
  // The valley breathes: narrow at the portal, broad at the lake, then
  // narrowing again toward the headwall gate.
  const wallStart =
    23 +
    17 * lake +
    7 * smooth((north - 255) / 120) -
    5 * smooth((north - 355) / 85) +
    // Valley PoC: the walls meander in and out along the valley, with an
    // independent phase per side, so the U-section is never the mirror
    // image the analytic baseline produced.
    valleyT *
      8 *
      lerp(vnoise(z * 0.009 - 2.2, -7.7), vnoise(z * 0.009 + 5.1, 14.1), smooth((x + 26) / 52));
  let h = SITE_H - valleyFloorDropAt(z);
  h += Math.pow(smooth((ax - wallStart) / 72), 1.55) * (17 + 8 * smooth((north - 80) / 190));
  h += smooth((ax - 135) / 205) * 30;
  // Ridge noise on the walls only — the floor stays walkable.
  const wallMask = smooth((ax - wallStart) / 55);
  h +=
    wallMask *
    (vnoise(x * 0.016 + 4.7, z * 0.016 - 8.3) * 2.6 + vnoise(x * 0.045 - 9.1, z * 0.045 + 3.3) * 1.1) *
    (1 + 0.5 * smooth((north - 120) / 180));
  // Gentle floor roll, growing away from the walkway.
  const rollAmp = 0.15 + 0.85 * smooth((ax - 10) / 34);
  h += rollAmp * (1.1 * vnoise(x * 0.045 + 3.1, z * 0.045 - 1.2) + 0.5 * vnoise(x * 0.13 - 8.2, z * 0.13 + 5.6));
  // M06 spurs and terraces: staggered shoulders that layer the view.
  h += spur(x, z, -44, -152, 27, 44, 5.2);
  h += spur(x, z, 50, -228, 30, 50, 6.2);
  h += spur(x, z, -40, -312, 29, 54, 7.2);
  h += spur(x, z, 47, -352, 32, 48, 6.4);
  // Valley PoC — domain-warped ridged relief: geological undulation at
  // ~90/38/18 m wavelengths, full strength on the walls and spurs, eased
  // on the open floor, and damped to zero inside the trail corridor and
  // the river channel so the signed-off cameras, waterline and route
  // grounding are untouched. Centred ridges (not one-sided bumps) keep
  // the result free of spikes and synthetic repetition.
  if (valleyT > 0) {
    const pdv = Math.abs(x - pathCenterX(z));
    const rdv = Math.abs(x - riverCenterX(z));
    const detailMask =
      valleyT *
      smooth((pdv - 8) / 20) *
      smooth((rdv - riverHalfWidthAt(z) - 3) / 16) *
      (0.35 + 0.65 * wallMask);
    if (detailMask > 0.002) {
      const wxp = x + 15 * vnoise(x * 0.0075 + 3.7, z * 0.0075 - 1.9);
      const wzp = z + 15 * vnoise(x * 0.0075 - 6.2, z * 0.0075 + 4.4);
      const r1 = Math.pow(1 - Math.abs(vnoise(wxp * 0.011 + 2.2, wzp * 0.011 - 5.5)), 1.7);
      const r2 = Math.pow(1 - Math.abs(vnoise(wxp * 0.026 - 7.9, wzp * 0.026 + 1.1)), 2.0);
      const r3 = Math.pow(1 - Math.abs(vnoise(wxp * 0.055 + 5.3, wzp * 0.055 - 3.6)), 2.2);
      h += detailMask * ((r1 - 0.45) * 4.2 + (r2 - 0.42) * 2.0 + (r3 - 0.4) * 0.6);
    }
  }
  // Northern headwall rim — with the forest gate notch lowered at its east end.
  const rimNoise = 24 + 13 * (0.5 + 0.5 * vnoise(x * 0.012 + 9.4, z * 0.012 - 4.4));
  const gateFactor = 0.24 + 0.76 * smooth((Math.abs(x - VALLEY.forestGateX) - 10) / 27);
  // Valley PoC: warp the headwall front into lobes (tongues and
  // embayments) instead of one straight contour; the warp is eased to
  // 30% near the trail so the gate approach keeps its signed-off line.
  const rimWarp =
    valleyT *
    24 *
    vnoise(x * 0.009 + 4.4, 8.8) *
    (0.3 + 0.7 * smooth((Math.abs(x - pathCenterX(z)) - 10) / 30));
  h += smooth((north - 175 - rimWarp) / 170) * rimNoise * (0.78 + 0.42 * smooth((north - 250) / 180)) * gateFactor;
  // … and the southern hills behind the arrival.
  h += smooth((z - 80) / 190) * 10;
  // M07 forest floor: rolling swells and depressions beyond the gate,
  // with the route benched gently through them (the trail and camera
  // ride the bench; away from it the floor stays uneven).
  const forestT = smooth((north - 425) / 60);
  if (forestT > 0) {
    h += forestT * (vnoise(x * 0.012 + 13.7, z * 0.012 - 4.2) * 3.2 + vnoise(x * 0.04 - 3.3, z * 0.04 + 9.8) * 1.1);
    const pd = Math.abs(x - pathCenterX(z));
    const bench = smooth((7 - pd) / 7);
    h = lerp(h, forestRouteYAt(z), bench * forestT * 0.85);
  }
  // M08 great-water basin: beyond the forest clearing the land falls
  // away east/north into a vast lake body (centre ≈ (190,-1080)) with
  // wobbled elliptical shores, three rocky islands, and the shoreline
  // route benched along its eastern shelf/promontory.
  const waterT = smooth((north - 725) / 60);
  if (waterT > 0) {
    const dx = (x - 190) / 280;
    const dz = (z + 1080) / 350;
    const dn = Math.sqrt(dx * dx + dz * dz);
    const wobble = vnoise(x * 0.008 + 3.1, z * 0.008 - 7.7) * 0.16;
    const basin = 1 - smooth((dn - 0.52 + wobble) / 0.4);
    if (basin > 0) {
      const depth = 2 + 7.5 * clamp01(1 - (dx * dx + dz * dz));
      const floor = greatWaterLevelAt(z) - depth + vnoise(x * 0.02 + 1.3, z * 0.02 - 2.9) * 0.8;
      h = lerp(h, floor, basin * 0.97 * waterT);
    }
    h += spur(x, z, 10, -1020, 34, 50, 9);
    h += spur(x, z, 230, -1130, 48, 70, 17);
    h += spur(x, z, 150, -905, 26, 36, 13);
    // Phase 07 basin scour: the deep-basin floor sat only ~level-7 with
    // a mid-lake sill at (200,-1140) barely below the surface, so a
    // low grazing sightline terminated on the basin floor before ever
    // reaching open water (capture frames showed dry lakebed). Deepen
    // the central basin ~4.5 m — shores, islands and levels unchanged.
    h -= spur(x, z, 185, -1080, 180, 260, 4.5) * basin;
    const pd = Math.abs(x - pathCenterX(z));
    const bench = smooth((17 - pd) / 17);
    h = lerp(h, waterRouteYAt(z), bench * waterT * 0.93);
  }
  // M09 the Heights: beyond the water overlook the country rises into a
  // high massif — broad uplift, ridged crest walls flanking the climb,
  // a shouldered eastern flank carrying the Sky Stair landmark, and a
  // northern high wall with a pass notch on the route's final gaze.
  // The switchback trail is benched through it all.
  const heightsT = smooth((north - 1240) / 160);
  if (heightsT > 0) {
    const pd = Math.abs(x - pathCenterX(z));
    h += smooth((north - 1300) / 550) * 85 * heightsT;
    const wallMask = smooth((pd - 72) / 115);
    const ridged = Math.pow(1 - Math.abs(vnoise(x * 0.006 + 7.7, z * 0.006 - 2.2)), 1.6);
    const ridged2 = Math.pow(1 - Math.abs(vnoise(x * 0.017 - 4.4, z * 0.017 + 6.1)), 2.2);
    h += heightsT * wallMask * (ridged * 52 + ridged2 * 20);
    h += heightsT * spur(x, z, 262, -1830, 105, 190, 15);
    const passFactor = smooth((Math.abs(x - 140) - 70) / 170);
    h += heightsT * smooth((north - 2120) / 320) * (26 + 74 * passFactor);
    const bench = smooth((46 - pd) / 46);
    h = lerp(h, heightsRouteYAt(z), bench * heightsT * 0.96);
  }
  // M10 the Destination: beyond the high pass the massif opens into a
  // broad, calm shelf — a natural stone amphitheatre. An elliptical
  // terrace is pressed flat around (140,-2620) with a low rim; the
  // enclosing high walls remain outside it, sheltering the arrival.
  const destT = smooth((north - 2180) / 160);
  if (destT > 0) {
    const e = Math.sqrt(((x - 140) / 270) ** 2 + ((z + 2620) / 310) ** 2);
    const shelf = 1 - smooth((e - 0.6) / 0.38);
    if (shelf > 0) {
      const rim = 7 * smooth((e - 0.5) / 0.5);
      h = lerp(h, destinationRouteYAt(z) + 1.6 + rim, shelf * destT * 0.96);
    }
    const pd = Math.abs(x - pathCenterX(z));
    const bench = smooth((26 - pd) / 26);
    h = lerp(h, destinationRouteYAt(z), bench * destT * 0.95);
  }
  // Architectural site: perfectly flat disc, blended out by r ≈ 68 m.
  const dSite = Math.hypot(x, z);
  h = lerp(SITE_H, h, smooth((dSite - 26) / 42));
  // River/lake channel: carved down from the smooth water level so the
  // bed sits below it and the banks rise above it (only beyond the portal).
  if (z < -14 && z > -805) {
    const level = waterLevelAt(z);
    const dd = Math.abs(x - riverCenterX(z));
    const halfW = riverHalfWidthAt(z);
    const profile = 1 - smooth((dd - halfW * 0.35) / (halfW * 0.95));
    if (profile > 0) {
      const bed = level - (0.55 + 1.0 * lake) * profile + (1 - profile) * 1.15;
      h = Math.min(h, bed);
    }
  }
  return h;
}

/** Phase 01 splat weights [grass, soil, rock, scree] for a terrain point.
 * Pure function of position (heightfield + slope + moisture noise), so
 * the terrain builder bakes it into a vertex attribute and the shader
 * mixes the four photographic layers. Vertex interpolation between
 * 7.7 m samples softens every boundary — no mask edges. */
export interface TerrainSplat {
  grass: number;
  soil: number;
  rock: number;
  scree: number;
}

export function terrainSplatWeights(x: number, z: number): TerrainSplat {
  const h = terrainHeightAt(x, z);
  const slope =
    Math.abs(terrainHeightAt(x + 1.5, z) - terrainHeightAt(x - 1.5, z)) +
    Math.abs(terrainHeightAt(x, z + 1.5) - terrainHeightAt(x, z - 1.5));
  const steep = slope / 2;
  const rock = clamp01((steep - 0.5) / 0.9);
  const noise = 0.5 + 0.5 * vnoise(x * 0.015 + 2.7, z * 0.015 - 5.1);
  let scree = smooth((h - 42) / 48) * (1 - rock) * (0.3 + 0.7 * noise);
  scree += smooth((h - 120) / 70) * (1 - rock) * 0.5;
  const base = clamp01(1 - rock - scree);
  let grass = base * clamp01(0.25 + 0.75 * noise);
  let soil = base - grass;
  // Forest floor: leaf-litter soil gathers under the canopy.
  const forestT = smooth((-z - 430) / 70) * (1 - smooth((-z - 780) / 120));
  const litter = base * 0.4 * forestT;
  soil += litter;
  grass -= litter;
  // Shoreline: wet soil at the waterline (river, lake, great water).
  if (z < -14) {
    const level = z > -760 ? waterYAt(z) : greatWaterLevelAt(z);
    const shore = smooth((level + 1.6 - h) / 1.6) * base;
    soil += shore * 0.75;
    grass -= shore * 0.75;
  }
  // Trail verge: worn earth beside the path.
  if (z < -30) {
    const pd = Math.abs(x - pathCenterX(z));
    const trail = (1 - smooth((pd - 2.2) / 3.2)) * base;
    soil += trail * 0.65;
    grass -= trail * 0.65;
  }
  grass = Math.max(0, grass);
  soil = Math.max(0, soil);
  scree = Math.max(0, Math.min(1, scree));
  const sum = grass + soil + rock + scree;
  if (sum <= 0) return { grass: 1, soil: 0, rock: 0, scree: 0 };
  return { grass: grass / sum, soil: soil / sum, rock: rock / sum, scree: scree / sum };
}

/** Water surface height along the river centreline. */
export function waterYAt(z: number): number {
  return waterLevelAt(z);
}

/**
 * Centreline of the natural trail: the east bank of the river/lake,
 * curving at the headwall into the forest gate, then (M07) bending
 * west through the ancient grove and east again to the high clearing
 * that faces the future Water region. The cameras ride near this line;
 * the rendered path ribbon follows it exactly.
 */
export function pathCenterX(z: number): number {
  const bank = riverCenterX(z) + riverHalfWidthAt(z) + 3.4;
  const gate = smooth((-z - 348) / 78);
  let x = lerp(bank, VALLEY.forestGateX, gate);
  const forestT = smooth((-z - 430) / 70);
  if (forestT > 0) {
    const t = -z - 430;
    const bend = -16 * Math.sin(t * 0.0075) + 26 * smooth((t - 210) / 120);
    x = lerp(x, VALLEY.forestGateX + bend, forestT);
  }
  // M08: the trail leaves the clearing eastward, following the
  // great-water shoreline shelf to the promontory overlook.
  const waterT = smooth((-z - 770) / 220);
  if (waterT > 0) x += 62 * waterT;
  // M09: switchbacks etched across the massif as the trail climbs.
  const heightsT = smooth((-z - 1320) / 180);
  if (heightsT > 0) {
    // Switchbacks ease out as the trail reaches the high pass and the
    // Destination shelf beyond it.
    const settle = 1 - smooth((-z - 2180) / 260);
    x += 34 * Math.sin((-z - 1300) * 0.011) * heightsT * settle;
  }
  // M12: the climb leans east toward the Sky Stair shoulder (evidence
  // frame 09: the landmark sat 80°+ off-axis from the old centreline).
  x += 40 * smooth((-z - 1300) / 320);
  return x;
}

/** Level of the great water body: meets the forest stream at z≈−760, easing down-basin. */
export function greatWaterLevelAt(z: number): number {
  return waterLevelAt(-760) - smooth((-z - 760) / 420) * 3.2;
}

/** Bench elevation of the shoreline route: forest clearing → shore shelf → promontory. */
export function waterRouteYAt(z: number): number {
  const north = -z;
  return (
    3.2 -
    4.5 * smooth((north - 740) / 120) +
    2.5 * smooth((north - 920) / 120) +
    9 * smooth((north - 1060) / 130) -
    2 * smooth((north - 1200) / 120)
  );
}

/** Bench elevation of the descent from the high pass onto the Destination shelf. */
export function destinationRouteYAt(z: number): number {
  const north = -z;
  return 78.8 - 5 * smooth((north - 2220) / 220) + 2.5 * smooth((north - 2480) / 220);
}

/** Bench elevation of the heights switchback trail: water overlook → high pass. */
export function heightsRouteYAt(z: number): number {
  const north = -z;
  return (
    8.8 +
    14 * smooth((north - 1350) / 200) +
    30 * smooth((north - 1600) / 250) +
    26 * smooth((north - 1850) / 250)
  );
}

/** Bench elevation of the forest route: gate → grove swale → saddle → clearing. */
export function forestRouteYAt(z: number): number {
  const north = -z;
  const saddle = 7 * smooth((north - 560) / 90) * (1 - smooth((north - 660) / 90));
  return 4.5 - 1.5 * smooth((north - 430) / 160) + saddle;
}

/** Unit direction from the scene toward the sun (matches the sky HDRI's sun). */
export const WORLD_SUN_DIR = new THREE.Vector3(-0.55, 0.69, 0.45).normalize();

/**
 * Measured sun position in Kloofendal 43d Clear 1K (brightest 8×8 block):
 * u ≈ 0.598. Azimuth convention follows the M30 environment alignment:
 * rotY ≈ targetAzimuth − (u − 0.5)·360°, with azimuth = atan2(z, x).
 */
const SKY_SUN_U = 0.598;
export const WORLD_SKY_ROTATION_Y = THREE.MathUtils.degToRad(
  (THREE.MathUtils.radToDeg(Math.atan2(WORLD_SUN_DIR.z, WORLD_SUN_DIR.x)) - (SKY_SUN_U - 0.5) * 360 + 360) % 360,
);

export interface CameraKeys {
  pos: THREE.CatmullRomCurve3;
  look: THREE.CatmullRomCurve3;
}

/**
 * Arrival → Reveal → Approach → Crossing → First Reveal (the opening).
 * Position keys ride a believable eye height above the ground (portal
 * passage keys are portal-local, so the path threads the skewed opening
 * exactly); look keys stay on the structure until the crossing, then
 * release into the valley. Preserved unchanged in M06 — the valley
 * chapter continues from its final key.
 */
export function buildCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const PL = (x: number, y: number, z: number) => portalLocalToWorld(x, y, z);

  // M02 opening: closer, lower, off-axis — the structure looms past the
  // frame edges (blade tip crops out right, fin near the top) instead of
  // presenting itself whole like an architectural render. The reveal at
  // key 1–2 then communicates the true scale as the camera swings in.
  //
  // M05 pacing (from first real frames): the M02 spacing completed the
  // crossing by ~40% of the scroll, leaving a long empty valley drift —
  // and the capture fractions missed the stages entirely. Early keys
  // move south, late keys pull in, so the throat crossing sits at
  // u≈0.45–0.56 (desktop) / 0.40–0.53 (mobile). Passage keys unchanged.
  const pos = isMobile
    ? [
        eye(7, 50, 2.6),
        eye(-8, 32, 3.2),
        eye(3, 14, 2.4),
        PL(0, 2.4, 11),
        PL(0, 2.4, -3),
        PL(1.5, 2.8, -20),
        eye(9, -38, 6.5),
        eye(6, -52, 5),
      ]
    : [
        eye(11, 58, 2.1),
        eye(-14, 38, 3.0),
        eye(4.5, 16, 2.3),
        PL(0, 2.4, 11),
        PL(0, 2.4, -3),
        PL(1.5, 2.8, -20),
        eye(11, -40, 7),
        eye(7, -56, 5.5),
      ];

  const look = [
    PL(-7, 19, 0),
    PL(-4, 14, 0),
    PL(0, 8, -25),
    PL(0, 5, -45),
    PL(0, 4.5, -70),
    new THREE.Vector3(-10, terrainHeightAt(-10, -120) + 3, -120),
    new THREE.Vector3(-4, terrainHeightAt(-4, -180) + 5, -180),
    new THREE.Vector3(0, terrainHeightAt(0, -260) + 7, -260),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

/**
 * M06 — The Valley chapter. Continues seamlessly from the opening's
 * final key (same position and gaze, so the chapter seam is invisible):
 * down the east-bank trail past the first river bend, along the lake's
 * eastern shore, up onto a high traverse beneath the west spur, then
 * descending to the forested gate-notch in the headwall. The gaze stays
 * ~200 m ahead on the journey's destination landmarks, so geography
 * expands gradually through the frame instead of arriving all at once.
 * Ends at the threshold — the Forest region itself is a later chapter.
 */
export function buildValleyCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);

  const pos = isMobile
    ? [
        eye(6, -52, 5),
        eye(2, -84, 4.5),
        eye(-5, -120, 5.5),
        eye(1, -150, 7),
        eye(9, -186, 7.5),
        eye(12, -220, 6.5),
        eye(6, -260, 9.5),
        eye(7, -302, 12),
        eye(15, -342, 10),
        eye(26, -380, 7.5),
        eye(32, -414, 6),
      ]
    : [
        eye(7, -56, 5.5),
        eye(3, -88, 4.5),
        eye(-4, -126, 5.5),
        eye(2, -158, 7),
        eye(10, -196, 7.5),
        eye(13, -232, 6.5),
        eye(7, -274, 9.5),
        eye(8, -318, 12),
        eye(16, -360, 10),
        eye(28, -402, 7.5),
        eye(34, -438, 6),
      ];

  const look = [
    // Exact opening-chapter final gaze (chapter seam continuity).
    new THREE.Vector3(0, terrainHeightAt(0, -260) + 7, -260),
    ground(-10, -292, 5),
    ground(-18, -330, 8),
    ground(-4, -365, 5),
    ground(14, -398, 6),
    ground(30, -432, 7),
    ground(VALLEY.forestGateX, -470, 9),
    ground(35, -515, 12),
    ground(36, -565, 15),
    ground(36, -620, 18),
    ground(36, -690, 22),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

/**
 * M07 — The Forest chapter. Continues seamlessly from the valley
 * chapter's final key (the forest-gate threshold): through the gate
 * notch into deepening canopy, a westward swing past the ancient
 * grove ring, a climb to the saddle clearing, a narrow passage
 * between hero trees, and out onto the high end clearing whose gaze
 * opens north-east through the ridge notch toward the future Water
 * region. The Water region itself is a later chapter.
 */
export function buildForestCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const route = (z: number, h: number) => eye(pathCenterX(z), z, h);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  // Phase 07: the gaze travels DOWN the forest corridor (ahead point
  // on the path line), so hero trees flank the frame and canopy
  // layers pass in parallax — instead of staring at the bare eastern
  // valley wall (the old eastern look targets emptied the frame).
  const ahead = (z: number, h: number) => ground(pathCenterX(z), z, h);
  // Shared seam gaze with the water chapter: the lake's SE surface,
  // so the forest exit already anticipates the great reveal.
  const lakeGaze = new THREE.Vector3(60, greatWaterLevelAt(-1150) + 4, -1150);

  const pos = isMobile
    ? [
        eye(32, -414, 6),
        route(-452, 5),
        route(-486, 6),
        route(-524, 7.5),
        route(-562, 9),
        route(-596, 10),
        route(-634, 8),
        route(-672, 7),
        route(-706, 9),
      ]
    : [
        eye(34, -438, 6),
        route(-470, 5),
        route(-505, 6),
        route(-545, 7.5),
        route(-585, 9),
        route(-620, 10),
        route(-660, 8),
        route(-700, 7),
        route(-735, 9),
      ];

  const look = isMobile
    ? [
        // Exact valley-chapter final gaze (chapter seam continuity).
        ground(36, -690, 22),
        ahead(-545, 7),
        ahead(-600, 8),
        ahead(-645, 9),
        ahead(-685, 11),
        ahead(-730, 14),
        ahead(-785, 18),
        ahead(-855, 24),
        lakeGaze,
      ]
    : [
        // Exact valley-chapter final gaze (chapter seam continuity).
        ground(36, -690, 22),
        ahead(-575, 7),
        ahead(-630, 8),
        ahead(-680, 9),
        ahead(-720, 11),
        ahead(-765, 14),
        ahead(-820, 18),
        ahead(-890, 24),
        lakeGaze,
      ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

export function buildWaterCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const route = (z: number, h: number) => eye(pathCenterX(z), z, h);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const lakeEye = (x: number, z: number, h: number) =>
    new THREE.Vector3(x, greatWaterLevelAt(z) + h, z);
  const lakePt = (x: number, z: number, dy: number) =>
    new THREE.Vector3(x, greatWaterLevelAt(z) + dy, z);
  // Phase 07: the lake is the subject. The old keys hugged the dry
  // sill west of the basin while the gaze sat on the +100 m far
  // wall, so the water never entered the sightline. Now the camera
  // follows the causeway route north (dense keys — the slot is
  // narrow, with spur walls either side), crosses at the SE shore
  // dip (z~-925, where terrain falls below lake level), veers east
  // over the deep water (wet z -900..-1290, x 20..320), rises
  // across the north basin and exits over the north shore, gaze
  // lifting from the far-shore water to the Sky Stair shoulder —
  // the anticipation hand-off to the heights ascent.
  const lakeGaze = lakePt(60, -1150, 4);
  const stairGaze = ground(255, -1930, 18);

  const pos = isMobile
    ? [
        route(-706, 9),
        route(-750, 11),
        route(-795, 11),
        route(-845, 10),
        eye(120, -915, 10),
        lakeEye(165, -985, 11.5),
        lakeEye(178, -1040, 10.5),
        lakeEye(188, -1095, 9.5),
        lakeEye(194, -1145, 10.5),
        lakeEye(189, -1195, 11.5),
        lakeEye(184, -1245, 13),
        lakeEye(179, -1295, 14),
        eye(155, -1330, 17),
        route(-1350, 16),
        route(-1430, 14),
      ]
    : [
        route(-735, 9),
        route(-780, 11),
        route(-825, 11),
        route(-875, 10),
        eye(125, -925, 10),
        lakeEye(170, -990, 10.5),
        lakeEye(185, -1040, 9.5),
        lakeEye(195, -1090, 8.5),
        lakeEye(200, -1140, 9.5),
        lakeEye(195, -1190, 10.5),
        lakeEye(190, -1240, 12),
        lakeEye(185, -1290, 13),
        eye(160, -1335, 15),
        route(-1360, 16),
        route(-1440, 13),
      ];

  const look = [
    // Exact forest-chapter final gaze (chapter seam continuity).
    // Phase 07: the gaze leaves the causeway slot along the seam
    // ray, then scans the lake surface in wide alternating sweeps
    // (arc-length pacing keeps the water centre-frame through the
    // crossing — shore/stair targets would lift the gaze away far
    // too early), finally lifting to the Sky Stair shoulder as
    // the camera exits over the north shore.
    lakeGaze,
    // Down the causeway slot (short route-ahead targets — the
    // gorge walls are 10-20 m from the centreline here, so any
    // far gaze terminates on the slot wall; the release eastward
    // to the lake surface happens at the dip crossing).
    ground(pathCenterX(-885), -885, 10),
    lakePt(130, -1095, 1.5),
    lakePt(130, -1160, 1.5),
    lakePt(160, -1220, 0.6),
    lakePt(170, -1240, 0.6),
    lakePt(150, -1260, 0.6),
    lakePt(180, -1280, 0.6),
    lakePt(165, -1305, 0.8),
    lakePt(190, -1230, 0.8),
    lakePt(200, -1280, 1.2),
    ground(212, -1505, 8),
    ground(238, -1740, 14),
    stairGaze,
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

export function buildHeightsCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const route = (z: number, h: number) => eye(pathCenterX(z), z, h);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  // Phase 07 round 4: the route-hugging camera gazed into the bench
  // wall 40-70 m out and the Sky Stair (cut into the east wall
  // 90-140 m above the route) never entered the frame — the bench
  // shoulder between route and stair blocks every sightline from
  // gully floor level. The climb now rides the bench's east
  // shoulder, offset toward the stair and lifted 34-45 m, gazing
  // flight-to-flight up the Sky Stair before settling onto the
  // route ahead for the pass. Probe-verified: sightlines to the
  // gazed flight clear the shoulder, min terrain clearance ≥13 m.
  // Endpoints stay the exact water-exit / destination-entry seam
  // keys (route(-1440/-1430) → route(-2135/-2095), gaze
  // ground(255,-1930,18) → ground(150,-2620,70) ×2).
  const routePt = (z: number, h: number) => ground(pathCenterX(z), z, h);
  const shoulder = (z: number, off: number, h: number) => eye(pathCenterX(z) + off, z, h);

  const pos = isMobile
    ? [
        route(-1430, 14),
        shoulder(-1550, 20, 60),
        shoulder(-1650, 24, 66),
        shoulder(-1750, 24, 70),
        shoulder(-1850, 20, 70),
        shoulder(-1950, 14, 66),
        route(-2065, 27),
        route(-2095, 14),
      ]
    : [
        route(-1440, 13),
        shoulder(-1560, 30, 56),
        shoulder(-1660, 35, 62),
        shoulder(-1760, 35, 66),
        shoulder(-1860, 30, 66),
        shoulder(-1960, 22, 62),
        route(-2075, 26),
        route(-2135, 14),
      ];

  const look = [
    // Exact water-chapter final gaze (chapter seam continuity).
    ground(255, -1930, 18),
    // Sky Stair flights, deck height +8..10 — gazed one flight
    // ahead. Rounds 9-10: shoulder keys raised +14 m then +8 m
    // (the round-8 frame was still slope-dominated on the right);
    // probe-verified 40 m cone clearance at t=0.497 goes from
    // +9.0/-10.8 m (desk/mob) to +31.2/+10.9 m, mid-chapter
    // sightline minimum 45 m -> 133 m.
    ground(178, -1655, 8),
    ground(215, -1760, 9),
    ground(255, -1870, 10),
    ground(285, -1965, 10),
    ground(300, -2030, 9),
    routePt(-2180, 14),
    routePt(-2300, 18),
    ground(200, -2420, 55),
    ground(150, -2620, 70),
    ground(150, -2620, 70),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

export function buildDestinationCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const route = (z: number, h: number) => eye(pathCenterX(z), z, h);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);

  const pos = isMobile
    ? [
        route(-2095, 14),
        route(-2210, 12),
        route(-2325, 11),
        route(-2435, 10),
        route(-2530, 9),
        route(-2605, 8.5),
        route(-2655, 8),
      ]
    : [
        route(-2135, 14),
        route(-2255, 12),
        route(-2375, 11),
        route(-2490, 10),
        route(-2590, 9),
        route(-2665, 8.5),
        route(-2715, 8),
      ];

  const look = [
    // Exact heights-chapter final gaze (chapter seam continuity).
    ground(150, -2620, 70),
    ground(145, -2750, 22),
    ground(140, -2850, 30),
    ground(145, -2980, 42),
    ground(155, -3120, 55),
    ground(160, -3250, 68),
    ground(165, -3400, 80),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

/**
 * Phase 02 — ecological vegetation placement.
 *
 * Pure, deterministic generation shared by the renderer and its tests:
 * a seeded cell-hash scatter gated by ecological zone density fields
 * (chapter geography, elevation, Phase 01 splat weights, clearing
 * noise) and hard landmark clearances (portal disc + approach walk,
 * trail corridor, Sky Stair corridor, destination runway). The same
 * (x, z) candidate produces the same jitter/acceptance draws in both
 * tiers, so the mobile plan is a strict subset of the desktop plan.
 * LOD: desktop 'hi' within 115 m of the trail (camera corridor),
 * 'lo' beyond; mobile is 'lo' everywhere.
 */

export type VegetationTier = 'desktop' | 'mobile';
export type VegetationCategory = 'tree' | 'sapling' | 'bush' | 'grass' | 'debris' | 'rock';
export type VegetationSpeciesId =
  | 'island-tree-01' | 'island-tree-02' | 'island-tree-03' | 'fir-tree-01' | 'quiver-tree-01' | 'tree-small-02'
  | 'fir-sapling-medium' | 'pine-sapling-small'
  | 'shrub-01' | 'shrub-02' | 'shrub-04' | 'rooibos-bush' | 'fern-02' | 'shrub-sorrel-01'
  | 'grass-medium-02' | 'grass-bermuda-01'
  | 'bark-debris-01' | 'dry-branches-01' | 'dead-trunk-01' | 'tree-stump-01'
  | 'rock-moss-set-01' | 'rock-moss-set-02';

export interface VegetationSpeciesMeta {
  category: VegetationCategory;
  /** Triangles drawn per instance (rock sets: per-sub-rock average). */
  trisHi: number;
  trisLo: number;
  /** Native model height in metres (scales below target mature sizes). */
  height: number;
  scaleMin: number;
  scaleMax: number;
}

/** Measured from the shipped GLBs (public/models/vegetation-ph02/). */
export const VEGETATION_SPECIES: Record<VegetationSpeciesId, VegetationSpeciesMeta> = {
  'island-tree-01': { category: 'tree', trisHi: 84472, trisLo: 19131, height: 5.0, scaleMin: 1.25, scaleMax: 2.5 },
  'island-tree-02': { category: 'tree', trisHi: 64774, trisLo: 17112, height: 3.4, scaleMin: 1.9, scaleMax: 3.1 },
  'island-tree-03': { category: 'tree', trisHi: 95346, trisLo: 94783, height: 2.6, scaleMin: 2.7, scaleMax: 4.3 },
  'fir-tree-01': { category: 'tree', trisHi: 98417, trisLo: 98426, height: 18.9, scaleMin: 0.55, scaleMax: 0.95 },
  'quiver-tree-01': { category: 'tree', trisHi: 19988, trisLo: 6989, height: 2.7, scaleMin: 2.5, scaleMax: 3.9 },
  'tree-small-02': { category: 'tree', trisHi: 90845, trisLo: 91553, height: 4.5, scaleMin: 1.6, scaleMax: 2.5 },
  'fir-sapling-medium': { category: 'sapling', trisHi: 18759, trisLo: 18605, height: 8.7, scaleMin: 0.45, scaleMax: 0.8 },
  'pine-sapling-small': { category: 'sapling', trisHi: 11713, trisLo: 4080, height: 1.28, scaleMin: 2.6, scaleMax: 4.3 },
  'shrub-01': { category: 'bush', trisHi: 10999, trisLo: 6603, height: 0.39, scaleMin: 1.6, scaleMax: 3.1 },
  'shrub-02': { category: 'bush', trisHi: 6172, trisLo: 2731, height: 1.68, scaleMin: 0.8, scaleMax: 1.5 },
  'shrub-04': { category: 'bush', trisHi: 5855, trisLo: 2696, height: 0.21, scaleMin: 3.2, scaleMax: 6.0 },
  'rooibos-bush': { category: 'bush', trisHi: 9165, trisLo: 4458, height: 0.54, scaleMin: 1.9, scaleMax: 3.4 },
  'fern-02': { category: 'bush', trisHi: 1443, trisLo: 999, height: 0.39, scaleMin: 1.8, scaleMax: 3.2 },
  'shrub-sorrel-01': { category: 'bush', trisHi: 2581, trisLo: 1849, height: 0.06, scaleMin: 2.2, scaleMax: 4.2 },
  'grass-medium-02': { category: 'grass', trisHi: 2342, trisLo: 1400, height: 0.4, scaleMin: 1.1, scaleMax: 2.7 },
  'grass-bermuda-01': { category: 'grass', trisHi: 400, trisLo: 400, height: 0.15, scaleMin: 1.6, scaleMax: 3.6 },
  'bark-debris-01': { category: 'debris', trisHi: 10086, trisLo: 10118, height: 0.11, scaleMin: 1.2, scaleMax: 2.6 },
  'dry-branches-01': { category: 'debris', trisHi: 4351, trisLo: 4339, height: 0.34, scaleMin: 1.0, scaleMax: 2.0 },
  'dead-trunk-01': { category: 'debris', trisHi: 12000, trisLo: 4992, height: 0.29, scaleMin: 1.0, scaleMax: 2.2 },
  'tree-stump-01': { category: 'debris', trisHi: 7500, trisLo: 3799, height: 0.57, scaleMin: 1.0, scaleMax: 2.0 },
  'rock-moss-set-01': { category: 'rock', trisHi: 1832, trisLo: 916, height: 1.76, scaleMin: 0.7, scaleMax: 2.4 },
  'rock-moss-set-02': { category: 'rock', trisHi: 2099, trisLo: 743, height: 1.37, scaleMin: 0.7, scaleMax: 2.4 },
};

export interface VegetationPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  species: VegetationSpeciesId;
  lod: 'hi' | 'lo';
  /** Per-instance brightness multiplier (0.75–1.15) breaking repetition. */
  shade: number;
  hero?: boolean;
}

export interface VegetationPlan {
  trees: VegetationPlacement[];
  saplings: VegetationPlacement[];
  bushes: VegetationPlacement[];
  grass: VegetationPlacement[];
  debris: VegetationPlacement[];
  rocks: VegetationPlacement[];
}

function vegHash(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Trail samples (every 18 m) for route-distance queries (LOD, density). */
const VEG_ROUTE_STEP = 18;
const VEG_ROUTE_Z0 = 70;
const VEG_ROUTE: Array<[number, number]> = [];
for (let rz = VEG_ROUTE_Z0; rz >= -2800; rz -= VEG_ROUTE_STEP) {
  VEG_ROUTE.push([pathCenterX(rz), rz]);
}

/** 2D distance to the journey trail centreline (windowed search). */
export function routeDistanceAt(x: number, z: number): number {
  const idx = Math.max(0, Math.min(VEG_ROUTE.length - 1, Math.round((VEG_ROUTE_Z0 - z) / VEG_ROUTE_STEP)));
  let best = Infinity;
  for (let i = Math.max(0, idx - 7); i <= Math.min(VEG_ROUTE.length - 1, idx + 7); i++) {
    const dx = x - VEG_ROUTE[i][0];
    const dz = z - VEG_ROUTE[i][1];
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** Sky Stair flight line (M09): vegetation keeps this corridor clear. */
const VEG_STAIR_PTS: Array<[number, number]> = [
  [178, -1655], [215, -1760], [255, -1870], [285, -1965], [300, -2030],
];

function distToStair(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < VEG_STAIR_PTS.length - 1; i++) {
    const [ax, az] = VEG_STAIR_PTS[i];
    const [bx, bz] = VEG_STAIR_PTS[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const t = clamp01(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz));
    const dx = x - (ax + abx * t);
    const dz = z - (az + abz * t);
    const d = Math.hypot(dx, dz);
    if (d < best) best = d;
  }
  return best;
}

/** Combined slope rise over a 3 m baseline (mirrors the splat slope). */
function vegSlopeRise(x: number, z: number): number {
  return (
    Math.abs(terrainHeightAt(x + 1.5, z) - terrainHeightAt(x - 1.5, z)) +
    Math.abs(terrainHeightAt(x, z + 1.5) - terrainHeightAt(x, z - 1.5))
  );
}

interface VegBands {
  valley: number;
  forest: number;
  water: number;
  heights: number;
  dest: number;
}

function vegBands(z: number): VegBands {
  const north = -z;
  const valley = 1 - smooth((north - 400) / 60);
  const forest = smooth((north - 400) / 60) * (1 - smooth((north - 745) / 50));
  const water = smooth((north - 745) / 50) * (1 - smooth((north - 1290) / 80));
  const heights = smooth((north - 1290) / 80) * (1 - smooth((north - 2160) / 120));
  const dest = smooth((north - 2160) / 120);
  return { valley, forest, water, heights, dest };
}

interface VegDensity {
  tree: number;
  sapling: number;
  bush: number;
  grass: number;
  debris: number;
  rock: number;
}

const VEG_ISLANDS: Array<[number, number, number]> = [
  [10, -1015, 34], [230, -1130, 48], [150, -905, 26],
];

/** Fine-scale meadow patchiness ∈ [0, 1] (57 m + 143 m octaves). */
export function vegPatchiness(x: number, z: number): number {
  const a = vnoise(x * 0.0175 + 7.7, z * 0.0175 - 2.9) * 0.5 + 0.5;
  const b = vnoise(x * 0.007 - 4.2, z * 0.007 + 9.1) * 0.5 + 0.5;
  return clamp01(a * 0.65 + b * 0.35);
}

function vegDensity(x: number, z: number, h: number, routeDist: number): VegDensity {
  const b = vegBands(z);
  // Large-scale stands vs clearings (the ecosystem's patchiness).
  const patch = 0.5 + 0.5 * vnoise(x * 0.005 + 3.3, z * 0.005 - 1.9);
  const stand = 1 - 0.85 * smooth((patch - 0.62) / 0.3);
  const distSite = Math.hypot(x, z);
  const portalRamp = smooth((distSite - 30) / 65);
  const d: VegDensity = { tree: 0, sapling: 0, bush: 0, grass: 0, debris: 0, rock: 0 };
  const add = (f: number, tree: number, sapling: number, bush: number, grass: number, debris: number, rock: number) => {
    d.tree += f * tree;
    d.sapling += f * sapling;
    d.bush += f * bush;
    d.grass += f * grass;
    d.debris += f * debris;
    d.rock += f * rock;
  };
  // Valley woodland with meadow clearings; walls thin out with height.
  const valleyLat = 1 - 0.6 * smooth((routeDist - 80) / 160);
  add(b.valley, 0.36 * stand * valleyLat * (1 - 0.55 * smooth((h - 16) / 20)), 0.13, 0.3, 0.6, 0.12, 0.07);
  // Forest core: dense near the route, layered understory and debris.
  const forestLat = 1 - 0.55 * smooth((routeDist - 70) / 130);
  add(b.forest, 0.52 * stand * forestLat, 0.18 * stand, 0.42, 0.32, 0.22, 0.08);
  // Great water: open basin stays clear; islands carry stands, the
  // shore ring carries turf and shrubs, far shore masses beyond.
  if (b.water > 0.001) {
    const dn = Math.hypot((x - 190) / 280, (z + 1080) / 350);
    if (dn >= 0.8 && dn < 1.12) add(b.water, 0.12, 0.08, 0.38, 0.75, 0.18, 0.22);
    else if (dn >= 1.12) add(b.water, 0.26 * stand, 0.12, 0.28, 0.5, 0.14, 0.14);
    for (const [ix, iz, ir] of VEG_ISLANDS) {
      const f = b.water * (1 - smooth((Math.hypot(x - ix, z - iz) - ir) / 14));
      if (f > 0.001) add(f, 0.45, 0.22, 0.35, 0.45, 0.1, 0.22);
    }
    // Phase 08: a true waterline band — sedge turf, driftwood and
    // shore shrubs gather where terrain meets the water (height
    // over the local lake/river level), tightening the shore
    // ecology the ellipse ring only approximated.
    if (z < -14) {
      const level = z > -760 ? waterYAt(z) : greatWaterLevelAt(z);
      const shoreBand = 1 - smooth((h - level - 1.1) / 1.9);
      if (shoreBand > 0.001) add(b.water * shoreBand, 0, 0, 0.14, 0.5, 0.32, 0.05);
    }
  }
  // Heights: trees retreat upslope into firs, then alpine cushion.
  const elevFall = 1 - smooth((h - 45) / 75);
  const standH = 1 - 0.6 * smooth((patch - 0.62) / 0.3);
  const benchBonus = 1 + 0.35 * (1 - smooth((routeDist - 55) / 40));
  add(
    b.heights,
    0.8 * benchBonus * elevFall * (1 - smooth((h - 140) / 30)) * standH,
    0.18 * elevFall,
    0.26 * (1 - smooth((h - 165) / 35)),
    0.26 * (1 - smooth((h - 185) / 30)),
    0.1,
    0.22,
  );
  // Destination shelf: interior stays open; a framing ring dresses
  // the rim so the architecture is revealed, not hidden.
  if (b.dest > 0.001) {
    const e = Math.hypot((x - 140) / 270, (z + 2620) / 310);
    const inside = 1 - smooth((e - 0.55) / 0.3);
    const rim = smooth((e - 0.52) / 0.18) * (1 - smooth((e - 0.92) / 0.28));
    add(b.dest, rim * 0.8, rim * 0.2, rim * 0.45 + inside * 0.08, 0.5 * (1 - 0.5 * inside), 0.1, 0.18);
  }
  // Far field thins out — dressed, but not wall-to-wall (and distant
  // trees are the budget's long tail).
  const farFall = 1 - 0.55 * smooth((routeDist - 200) / 220);
  d.tree *= farFall;
  d.sapling *= 1 - 0.4 * smooth((routeDist - 220) / 240);
  // Portal clearing: monument first, forest emerges beyond ~95 m.
  d.tree *= portalRamp;
  d.sapling *= portalRamp;
  d.bush *= 0.15 + 0.85 * portalRamp;
  d.debris *= portalRamp;
  d.grass *= 0.35 + 0.65 * portalRamp;
  d.rock *= 0.2 + 0.8 * portalRamp;
  return d;
}

const VEG_SLOPE_MAX: Record<VegetationCategory, number> = {
  tree: 3.9, sapling: 4.2, bush: 4.6, grass: 5.2, debris: 4.4, rock: 5.0,
};
const VEG_WATER_MARGIN: Record<VegetationCategory, number> = {
  tree: 1.15, sapling: 0.9, bush: 0.55, grass: 0.22, debris: 0.7, rock: 0.25,
};

function vegCorridorHalf(z: number): number {
  // M07/M08 authored clearings around the grove, overlook and promontory.
  if (z > -630 && z < -560) return 11;
  if (z > -745 && z < -675) return 10;
  if (z > -1210 && z < -1150) return 10;
  return z < -1320 ? 5 : 6.5;
}

function vegBlocked(x: number, z: number, h: number, cat: VegetationCategory): boolean {
  // Waterline: nothing stands in the river, lake or great water.
  if (z < -14) {
    const level = z > -760 ? waterYAt(z) : greatWaterLevelAt(z);
    if (h < level + VEG_WATER_MARGIN[cat]) return true;
  }
  const distSite = Math.hypot(x, z);
  // Portal disc + the south approach walk (open sightlines).
  if (distSite < 30 && cat !== 'grass') return true;
  if (z > -12 && z < 68 && Math.abs(x) < 7.5 && cat !== 'grass') return true;
  // Trail corridor (never on the narrative route itself).
  if (z < -30) {
    const pd = Math.abs(x - pathCenterX(z));
    const half =
      cat === 'tree' ? vegCorridorHalf(z)
      : cat === 'sapling' ? 5
      : cat === 'bush' ? 3.0
      : cat === 'grass' ? 1.8
      : cat === 'debris' ? 3.2
      : 6.0;
    if (pd < half) return true;
  }
  // Sky Stair silhouette corridor.
  if (cat === 'tree' || cat === 'sapling' || cat === 'bush') {
    if (distToStair(x, z) < 16) return true;
  } else if (cat === 'debris' || cat === 'rock') {
    if (distToStair(x, z) < 11) return true;
  }
  // Destination runway strip stays clean for the fashion reveal.
  if (Math.abs(x - 140) < 24 && z > -2680 && z < -2400) return true;
  return false;
}

function pickWeighted(r: number, weights: Array<[VegetationSpeciesId, number]>): VegetationSpeciesId {
  let total = 0;
  for (const [, w] of weights) total += w;
  let acc = r * total;
  for (const [id, w] of weights) {
    acc -= w;
    if (acc <= 0) return id;
  }
  return weights[weights.length - 1][0];
}

function vegSpeciesFor(
  cat: VegetationCategory,
  _x: number,
  z: number,
  h: number,
  r: number,
  routeDist: number,
): VegetationSpeciesId {
  const b = vegBands(z);
  if (cat === 'tree') {
    const firBoost = 1 + 0.9 * smooth((h - 14) / 30);
    // Single-tier heavy species (≈95k tris at every LOD) only appear in
    // the near-route band where their detail is actually seen; the far
    // field is carried by the cheap island-tree lo tiers.
    const near03 = routeDist < 95 ? 1 : 0;
    const nearFir = routeDist < 105 ? 1 : 0;
    const nearSmall = routeDist < 80 ? 1 : 0;
    return pickWeighted(r, [
      ['island-tree-01', 0.4 * b.valley + 0.22 * b.forest + 0.42 * b.water],
      ['island-tree-02', 0.38 * b.valley + 0.38 * b.forest + 0.3 * b.water + 0.3 * b.heights + 0.34 * b.dest],
      ['island-tree-03', near03 * (0.12 * b.valley + 0.2 * b.forest + 0.1 * b.water + 0.08 * b.heights + 0.16 * b.dest)],
      ['fir-tree-01', nearFir * (0.1 * b.forest + 0.18 * b.water + 0.52 * b.heights + 0.24 * b.dest) * firBoost],
      ['quiver-tree-01', 0.14 * b.heights + 0.26 * b.dest],
      ['tree-small-02', nearSmall * (0.05 * b.valley + 0.05 * b.forest + 0.05 * b.heights)],
    ]);
  }
  if (cat === 'sapling') {
    const pineW = clamp01(0.15 + 0.55 * smooth((h - 25) / 70) + 0.2 * b.heights);
    return r < pineW ? 'pine-sapling-small' : 'fir-sapling-medium';
  }
  if (cat === 'bush') {
    return pickWeighted(r, [
      ['shrub-01', 0.24 * b.valley + 0.3 * b.water],
      ['shrub-02', 0.18 * b.valley + 0.26 * b.forest + 0.2 * b.heights + 0.3 * b.dest],
      ['shrub-04', 0.12 * b.valley + 0.16 * b.forest + 0.3 * b.heights],
      ['rooibos-bush', 0.24 * b.valley + 0.14 * b.forest + 0.22 * b.water + 0.38 * b.heights + 0.3 * b.dest],
      ['fern-02', 0.3 * b.forest + 0.2 * b.water + 0.12 * b.heights + 0.25 * b.dest],
      ['shrub-sorrel-01', 0.22 * b.valley + 0.14 * b.forest + 0.28 * b.water + 0.15 * b.dest],
    ]);
  }
  if (cat === 'grass') {
    if (z < -14) {
      // Phase 08: tall sedge (grass-medium-02) owns the waterline;
      // close-cropped bermuda takes over further up the bank.
      const level = z > -760 ? waterYAt(z) : greatWaterLevelAt(z);
      const shore = h < level + 2 ? 0.25 : h < level + 3.5 ? 0.35 : 0.06;
      if (r < shore) return 'grass-bermuda-01';
    }
    return 'grass-medium-02';
  }
  if (cat === 'debris') {
    // Phase 08: driftwood (dead-trunk) collects at the waterline.
    let drift = 1;
    if (z < -14) {
      const level = z > -760 ? waterYAt(z) : greatWaterLevelAt(z);
      if (h < level + 2.5) drift = 2.4;
    }
    return pickWeighted(r, [
      ['bark-debris-01', 0.2 * b.valley + 0.34 * b.forest + 0.15 * b.water + 0.3 * b.heights + 0.2 * b.dest],
      ['dry-branches-01', 0.3 * b.valley + 0.24 * b.forest + 0.2 * b.water + 0.5 * b.heights + 0.3 * b.dest],
      ['dead-trunk-01', (0.2 * b.valley + 0.22 * b.forest + 0.35 * b.water + 0.2 * b.dest) * drift],
      ['tree-stump-01', 0.3 * b.valley + 0.2 * b.forest + 0.3 * b.water + 0.2 * b.heights + 0.3 * b.dest],
    ]);
  }
  return r < 0.5 ? 'rock-moss-set-01' : 'rock-moss-set-02';
}

const VEG_CELL: Record<VegetationCategory, number> = {
  tree: 20, sapling: 23, bush: 13, grass: 11, debris: 27, rock: 19,
};
const VEG_SALT: Record<VegetationCategory, number> = {
  tree: 11, sapling: 23, bush: 37, grass: 53, debris: 71, rock: 89,
};
const VEG_TIER_SCALE: Record<VegetationTier, Record<VegetationCategory, number>> = {
  desktop: { tree: 1, sapling: 1, bush: 1, grass: 1, debris: 1, rock: 1 },
  mobile: { tree: 0.28, sapling: 0.3, bush: 0.4, grass: 0.3, debris: 0.35, rock: 0.5 },
};
const VEG_BOUNDS = { x0: -720, x1: 820, z1: 90, z0: -2880 };

function vegSplatOk(cat: VegetationCategory, s: TerrainSplat): boolean {
  const ground = s.grass + s.soil;
  if (cat === 'tree') return ground >= 0.38 && s.scree <= 0.62;
  if (cat === 'sapling') return ground >= 0.3 && s.scree <= 0.66;
  if (cat === 'bush') return ground >= 0.22;
  if (cat === 'grass') return s.rock + s.scree <= 0.82;
  return true;
}

/**
 * Hand-authored hero trees preserved from the M02/M07/M12 composition
 * (portal framing, grove ancients, gate-approach sentinels). They sit
 * outside the scatter rules by design; everything around them is the
 * ecological system above.
 */
export const VEG_HEROES: Array<{
  x: number; z: number; rotY: number; scale: number; species: VegetationSpeciesId;
}> = [
  { x: 17, z: 26, rotY: 2.1, scale: 1.9, species: 'island-tree-01' },
  { x: -19, z: 18, rotY: 5.0, scale: 2.5, species: 'island-tree-02' },
  { x: 27, z: 41, rotY: 3.9, scale: 2.0, species: 'island-tree-02' },
  { x: pathCenterX(-578) - 13, z: -578, rotY: 1.2, scale: 3.6, species: 'island-tree-02' },
  { x: pathCenterX(-592) + 12, z: -592, rotY: 4.0, scale: 3.3, species: 'island-tree-01' },
  { x: pathCenterX(-610) - 11, z: -610, rotY: 2.6, scale: 3.9, species: 'island-tree-02' },
  { x: pathCenterX(-655) + 13, z: -655, rotY: 5.3, scale: 3.4, species: 'island-tree-02' },
  { x: pathCenterX(-668) - 12, z: -668, rotY: 0.6, scale: 3.1, species: 'island-tree-01' },
  { x: pathCenterX(-715) - 15, z: -715, rotY: 3.1, scale: 3.0, species: 'island-tree-02' },
  { x: pathCenterX(-725) + 16, z: -725, rotY: 1.8, scale: 2.8, species: 'island-tree-01' },
  { x: pathCenterX(-485) - 11, z: -485, rotY: 0.7, scale: 3.1, species: 'island-tree-02' },
  { x: pathCenterX(-512) + 12, z: -512, rotY: 3.4, scale: 2.9, species: 'island-tree-01' },
  { x: pathCenterX(-548) - 12, z: -548, rotY: 5.1, scale: 3.4, species: 'island-tree-02' },
  // Phase 02: one fir framing the Sky Stair shoulder (37 m east of the
  // flight line — outside its clearance corridor, inside the gaze).
  { x: 252, z: -1740, rotY: 2.4, scale: 0.8, species: 'fir-tree-01' },
  // Phase 02: destination framing copses at the shelf rim (approach
  // south-west/east + far corners) — clear of the runway strip.
  { x: 58, z: -2485, rotY: 1.1, scale: 2.3, species: 'island-tree-02' },
  { x: 228, z: -2505, rotY: 4.2, scale: 0.72, species: 'fir-tree-01' },
  { x: 42, z: -2705, rotY: 5.6, scale: 3.3, species: 'island-tree-03' },
  { x: 246, z: -2725, rotY: 0.4, scale: 3.2, species: 'quiver-tree-01' },
];

/** Hand-placed outcrops grounding plinth, shores, grove and islands (M02–M08). */
export const VEG_HERO_ROCKS: Array<{ x: number; z: number; scale: number }> = [
  { x: 28, z: 14, scale: 1.15 },
  { x: -29, z: 10, scale: 0.95 },
  { x: 26, z: -15, scale: 1.3 },
  { x: -24, z: -13, scale: 0.8 },
  { x: 26, z: -205, scale: 2.2 },
  { x: -25, z: -224, scale: 2.6 },
  { x: 38, z: -300, scale: 2.8 },
  { x: -36, z: -332, scale: 3.0 },
  { x: 17, z: -392, scale: 2.2 },
  { x: 53, z: -418, scale: 2.6 },
  { x: pathCenterX(-612) - 7, z: -612, scale: 1.9 },
  { x: pathCenterX(-648) + 8, z: -648, scale: 2.3 },
  { x: pathCenterX(-700) - 9, z: -700, scale: 2.0 },
  { x: pathCenterX(-730) + 10, z: -730, scale: 1.7 },
  { x: pathCenterX(-880) - 6, z: -880, scale: 2.0 },
  { x: pathCenterX(-1040) + 7, z: -1040, scale: 2.6 },
  { x: pathCenterX(-1160) - 8, z: -1160, scale: 2.4 },
  { x: 24, z: -1008, scale: 1.6 },
  { x: 238, z: -1118, scale: 2.0 },
  // Phase 08: inlet pair flanking the causeway crossing where
  // the river meets the lake (camera passes eye(125,-925)).
  { x: 102, z: -916, scale: 2.1 },
  { x: 152, z: -946, scale: 1.8 },
];

const VEG_HI_RADIUS = 36;

export function buildVegetationPlacements(tier: VegetationTier): VegetationPlan {
  const plan: VegetationPlan = { trees: [], saplings: [], bushes: [], grass: [], debris: [], rocks: [] };
  const cats: VegetationCategory[] = ['tree', 'sapling', 'bush', 'grass', 'debris', 'rock'];
  const tierScale = VEG_TIER_SCALE[tier];
  for (const cat of cats) {
    const cell = VEG_CELL[cat];
    const salt = VEG_SALT[cat];
    const out = plan[cat === 'tree' ? 'trees' : cat === 'sapling' ? 'saplings' : cat === 'bush' ? 'bushes' : cat === 'grass' ? 'grass' : cat === 'debris' ? 'debris' : 'rocks'];
    const gx0 = Math.floor(VEG_BOUNDS.x0 / cell);
    const gx1 = Math.floor(VEG_BOUNDS.x1 / cell);
    const gz1 = Math.floor(VEG_BOUNDS.z1 / cell);
    const gz0 = Math.floor(VEG_BOUNDS.z0 / cell);
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const reject = vegHash(gx, gz, salt);
        const x = (gx + 0.12 + 0.76 * vegHash(gx, gz, salt + 1000)) * cell;
        const z = (gz + 0.12 + 0.76 * vegHash(gx, gz, salt + 2000)) * cell;
        const h = terrainHeightAt(x, z);
        const routeDist = routeDistanceAt(x, z);
        const density = vegDensity(x, z, h, routeDist)[cat];
        if (density <= 0.001) continue;
        if (cat !== 'rock' && reject >= density * tierScale[cat]) continue;
        const splat = terrainSplatWeights(x, z);
        let eff = density;
        // Naturalism: groundcover clumps and clearings at fine scale
        // (trees already get the 200 m stand noise in vegDensity).
        // Remaps are mean-preserving so plan counts/budgets hold.
        if (cat === 'grass' || cat === 'bush') eff *= 0.25 + 1.5 * vegPatchiness(x, z);
        else if (cat === 'debris') eff *= 0.6 + 0.8 * vegPatchiness(x, z);
        if (cat === 'rock') eff *= 0.5 + 1.1 * splat.rock + 0.5 * splat.scree;
        if (reject >= eff * tierScale[cat]) continue;
        if (!vegSplatOk(cat, splat)) continue;
        if (vegBlocked(x, z, h, cat)) continue;
        if (vegSlopeRise(x, z) > VEG_SLOPE_MAX[cat]) continue;
        const species = vegSpeciesFor(cat, x, z, h, vegHash(gx, gz, salt + 3000), routeDist);
        const meta = VEGETATION_SPECIES[species];
        const sr = vegHash(gx, gz, salt + 4000);
        out.push({
          x, y: h, z,
          rotY: vegHash(gx, gz, salt + 5000) * Math.PI * 2,
          scale: meta.scaleMin + (meta.scaleMax - meta.scaleMin) * Math.pow(sr, 1.3),
          species,
          lod: tier === 'desktop' && routeDist < VEG_HI_RADIUS ? 'hi' : 'lo',
          shade: 0.82 + 0.3 * vegHash(gx, gz, salt + 6000),
        });
      }
    }
  }
  // Heroes bypass the scatter (composed, not generated).
  for (const hero of VEG_HEROES) {
    plan.trees.push({
      x: hero.x, y: terrainHeightAt(hero.x, hero.z), z: hero.z,
      rotY: hero.rotY, scale: hero.scale, species: hero.species,
      lod: tier === 'desktop' ? 'hi' : 'lo', shade: 1, hero: true,
    });
  }
  VEG_HERO_ROCKS.forEach((rock, i) => {
    const routeDist = routeDistanceAt(rock.x, rock.z);
    plan.rocks.push({
      x: rock.x, y: terrainHeightAt(rock.x, rock.z), z: rock.z,
      rotY: vegHash(i, 7, 1234) * Math.PI * 2, scale: rock.scale,
      species: 'rock-moss-set-02',
      lod: tier === 'desktop' && routeDist < VEG_HI_RADIUS ? 'hi' : 'lo',
      shade: 1, hero: true,
    });
  });
  return plan;
}

/**
 * Phase 03 — water surface system constants & pure helpers.
 *
 * The lake/river shaders in WorldScene are generated from these same
 * constants (wave table, colours, tier config), so the JS mirrors here
 * and the GLSL cannot drift apart; tests pin the relationships
 * (depth→colour, foam band, displacement bounds, tier scaling).
 */

/** Long-swell wave table shared by the vertex shader and lakeWaveHeight. */
export interface LakeWave {
  dirX: number;
  dirZ: number;
  amp: number;
  speed: number;
}

export const LAKE_WAVES: LakeWave[] = [
  { dirX: 0.055, dirZ: 0.021, amp: 0.052, speed: 0.55 },
  { dirX: -0.038, dirZ: 0.064, amp: 0.042, speed: 0.42 },
  { dirX: 0.19, dirZ: -0.13, amp: 0.016, speed: 0.9 },
];

/** Vertex swell at a lake point/time (metres; |h| ≤ Σ amp ≈ 0.11 m). */
export function lakeWaveHeight(x: number, z: number, t: number): number {
  let h = 0;
  for (const w of LAKE_WAVES) h += Math.sin(x * w.dirX + z * w.dirZ + t * w.speed) * w.amp;
  return h;
}

/** Depth of the great water below the surface at (x, z); negative = dry land. */
export function lakeDepthAt(x: number, z: number): number {
  return greatWaterLevelAt(z) - terrainHeightAt(x, z);
}

/** Depth of the river below its surface at (x, z); negative = dry bank. */
export function riverDepthAt(x: number, z: number): number {
  return waterYAt(z) - terrainHeightAt(x, z);
}

/** 0 at the waterline → 1 in deep water (mirror of the shader curve). */
export function waterDepthFactor(depth: number): number {
  return clamp01(1 - Math.exp(-Math.max(depth, 0) * 0.42));
}

/** 1 at the waterline → 0 by 0.55 m depth (mirror of the shader foam band). */
export function shorelineFoamFactor(depth: number): number {
  return clamp01(1 - depth / 0.55);
}

/** Water colours (sRGB hex; converted to linear when uploaded). */
export const WATER_SHALLOW = '#77a88d';
export const WATER_MID = '#2a5249';
export const WATER_DEEP = '#14332e';
export const WATER_FOAM = '#e6eee0';

/** Prevailing wind over the great water (x/z components, unit-ish). */
export const WATER_WIND = { x: 0.83, z: 0.55 } as const;

/**
 * Naturalism — large-scale terrain tonal variation (JS mirror of the
 * splat shader's macro term; the GLSL hash imitates this formula).
 * Breaks the smooth-dune uniformity at 30–125 m scales.
 */
export function terrainMacroFactor(x: number, z: number): number {
  const n1 = vnoise(x * 0.008 + 11.7, z * 0.008 - 5.2) * 0.5 + 0.5;
  const n2 = vnoise(x * 0.03 - 3.1, z * 0.03 + 8.4) * 0.5 + 0.5;
  return 0.82 + (n1 * 0.6 + n2 * 0.4) * 0.3;
}

/** Per-layer albedo tints for the splat shader (deepen grass/soil).
 * Phase 07: scree/soil deepened further — near-white scree was
 * washing the heights switchback walls and forest corridor slopes
 * to flat pale beige in daylight. Daylight/exposure unchanged. */
export const TERRAIN_GRASS_TINT = [0.79, 0.87, 0.72] as const;
export const TERRAIN_SOIL_TINT = [0.83, 0.78, 0.7] as const;
export const TERRAIN_SCREE_TINT = [0.82, 0.8, 0.74] as const;

export interface WaterTierConfig {
  /** Lake grid resolution (segments per side). */
  lakeSegs: number;
  /** Vertex swell waves drawn from LAKE_WAVES. */
  waves: number;
  /** Fragment normal-detail noise octaves. */
  detailOctaves: number;
  /** Foam-band noise octaves. */
  foamOctaves: number;
}

export function waterConfigForTier(tier: VegetationTier): WaterTierConfig {
  return tier === 'mobile'
    ? { lakeSegs: 84, waves: 2, detailOctaves: 2, foamOctaves: 1 }
    : { lakeSegs: 120, waves: 3, detailOctaves: 4, foamOctaves: 2 };
}

/**
 * Phase 05 — cinematic choreography: per-chapter beat profiles.
 * Scroll progress still drives everything (fully reversible), but
 * each chapter glides with intent: a dwell of anticipation at the
 * entrance, a smoothstep glide, a settle at the exit; the gaze
 * leads the camera slightly; focal length (FOV) breathes with the
 * story — compression at the portal, expansion in the valley,
 * intimacy in the forest, the wide reveal at the water, focus in
 * the heights, settle at the destination. FOV endpoints chain
 * continuously across chapter joins.
 */
export type ChapterId = 'opening' | 'valley' | 'forest' | 'water' | 'heights' | 'destination';

export interface ChapterBeat {
  /** Fraction of the chapter held nearly still at entry (anticipation). */
  dwellIn: number;
  /** Fraction held at exit (settle before the next beat). */
  dwellOut: number;
  /** Look-curve lead in curve-parameter units (gaze anticipates travel). */
  lookLead: number;
  /** Desktop FOV at chapter entry/exit (mobile adds +13°). */
  fovIn: number;
  fovOut: number;
}

export const CHAPTER_ORDER: ChapterId[] = [
  'opening', 'valley', 'forest', 'water', 'heights', 'destination',
];

export const CHAPTER_BEATS: Record<ChapterId, ChapterBeat> = {
  opening: { dwellIn: 0.12, dwellOut: 0.0, lookLead: 0.03, fovIn: 47, fovOut: 41 },
  valley: { dwellIn: 0.04, dwellOut: 0.06, lookLead: 0.04, fovIn: 41, fovOut: 50 },
  forest: { dwellIn: 0.1, dwellOut: 0.04, lookLead: 0.02, fovIn: 50, fovOut: 45 },
  water: { dwellIn: 0.06, dwellOut: 0.1, lookLead: 0.05, fovIn: 45, fovOut: 55 },
  heights: { dwellIn: 0.08, dwellOut: 0.08, lookLead: 0.03, fovIn: 55, fovOut: 47 },
  destination: { dwellIn: 0.12, dwellOut: 0.0, lookLead: 0.01, fovIn: 47, fovOut: 44 },
};

/** Dwell → smoothstep glide → settle. Monotonic; flat at both dwells. */
export function beatEase(t: number, dwellIn: number, dwellOut: number): number {
  const a = clamp01(dwellIn);
  const b = clamp01(1 - dwellOut);
  if (t <= a) return 0;
  if (t >= b) return 1;
  const s = (t - a) / Math.max(1e-6, b - a);
  return s * s * (3 - 2 * s);
}

/** Choreographed focal length for a chapter at eased progress t. */
export function chapterFovAt(chapter: ChapterId, t: number, isMobile: boolean): number {
  const beat = CHAPTER_BEATS[chapter];
  const s = clamp01(t);
  const smooth = s * s * (3 - 2 * s);
  return beat.fovIn + (beat.fovOut - beat.fovIn) * smooth + (isMobile ? 13 : 0);
}
