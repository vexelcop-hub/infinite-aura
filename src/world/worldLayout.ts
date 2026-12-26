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
  // The valley breathes: narrow at the portal, broad at the lake, then
  // narrowing again toward the headwall gate.
  const wallStart =
    23 + 17 * lake + 7 * smooth((north - 255) / 120) - 5 * smooth((north - 355) / 85);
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
  // Northern headwall rim — with the forest gate notch lowered at its east end.
  const rimNoise = 24 + 13 * (0.5 + 0.5 * vnoise(x * 0.012 + 9.4, z * 0.012 - 4.4));
  const gateFactor = 0.24 + 0.76 * smooth((Math.abs(x - VALLEY.forestGateX) - 10) / 27);
  h += smooth((north - 175) / 170) * rimNoise * (0.78 + 0.42 * smooth((north - 250) / 180)) * gateFactor;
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

  const look = [
    // Exact valley-chapter final gaze (chapter seam continuity).
    ground(36, -690, 22),
    ground(38, -735, 14),
    ground(42, -780, 18),
    ground(46, -830, 22),
    ground(50, -885, 26),
    ground(54, -945, 30),
    ground(58, -1010, 34),
    ground(62, -1080, 38),
    ground(66, -1150, 42),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

/**
 * M08 — The Water chapter. Continues seamlessly from the forest
 * chapter's final key (the high clearing): emergence as the canopy
 * opens over the basin, first reveal of the great water, a shoreline
 * journey along the eastern shelf with island landmarks, an intimate
 * low pass at the coves, then a climb to the promontory overlook —
 * ending facing north-east across the water toward the far-shore
 * headland and the future Heights direction.
 */
export function buildWaterCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const route = (z: number, h: number) => eye(pathCenterX(z), z, h);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);

  const pos = isMobile
    ? [
        route(-706, 9),
        route(-762, 7),
        route(-822, 6),
        route(-886, 5.5),
        route(-954, 6.5),
        route(-1028, 8),
        route(-1106, 10.5),
        route(-1174, 9),
        route(-1238, 8),
      ]
    : [
        route(-735, 9),
        route(-790, 7),
        route(-850, 6),
        route(-915, 5.5),
        route(-985, 6.5),
        route(-1060, 8),
        route(-1140, 10.5),
        route(-1210, 9),
        route(-1275, 8),
      ];

  const look = [
    // Exact forest-chapter final gaze (chapter seam continuity).
    ground(66, -1150, 42),
    ground(84, -1180, 8),
    ground(30, -1280, 10),
    ground(-30, -1400, 14),
    ground(-10, -1470, 18),
    ground(20, -1540, 24),
    ground(95, -1500, 30),
    ground(105, -1580, 36),
    ground(115, -1670, 42),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

/**
 * M09 — The Heights chapter. Continues seamlessly from the water
 * chapter's final key (the promontory overlook): the ascent leaves the
 * shore and switchbacks up the massif; exposure widens with views back
 * across the water; the Sky Stair landmark emerges on the eastern
 * shoulder, is approached and encountered; the trail ends at the high
 * pass, gazing north through the notch toward the future Destination.
 */
export function buildHeightsCameraKeys(isMobile: boolean): CameraKeys {
  const eye = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);
  const route = (z: number, h: number) => eye(pathCenterX(z), z, h);
  const ground = (x: number, z: number, h: number) => new THREE.Vector3(x, terrainHeightAt(x, z) + h, z);

  const pos = isMobile
    ? [
        route(-1238, 8),
        route(-1345, 8),
        route(-1450, 9),
        route(-1555, 9.5),
        route(-1660, 10),
        route(-1765, 11),
        route(-1870, 12),
        route(-1975, 13),
        route(-2045, 13.5),
        route(-2095, 14),
      ]
    : [
        route(-1275, 8),
        route(-1375, 8),
        route(-1475, 9),
        route(-1575, 9.5),
        route(-1675, 10),
        route(-1775, 11),
        route(-1875, 12),
        route(-1975, 13),
        route(-2075, 13.5),
        route(-2135, 14),
      ];

  const look = [
    // Exact water-chapter final gaze (chapter seam continuity).
    ground(115, -1670, 42),
    ground(215, -1800, 16),
    ground(245, -1890, 20),
    ground(275, -2000, 24),
    ground(295, -2075, 28),
    ground(240, -2200, 60),
    ground(170, -2380, 55),
    ground(150, -2620, 70),
  ];

  return {
    pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
  };
}

/**
 * M10 — The Destination chapter. Continues seamlessly from the heights
 * chapter's final key (the high pass): the trail descends onto the
 * calm stone shelf, the colonnade terrace opens ahead framing the far
 * peaks, and the journey settles into its final still viewpoint as
 * the fashion editorial takes the stage.
 */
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
