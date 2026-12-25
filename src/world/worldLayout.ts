import * as THREE from 'three';

/**
 * THE IMPOSSIBLE PORTAL — layout mathematics for the `#/world-preview`
 * prototype (Milestone "01: The New World").
 *
 * Pure, deterministic geography shared by WorldScene (rendering) and its
 * unit tests: the valley heightfield, the winding river, the portal's
 * dimensions/transform, the sun/sky alignment and the Arrival → Reveal →
 * Approach → Crossing → First-Reveal camera choreography. No scene graph,
 * no DOM — everything here can be verified headlessly.
 *
 * Geography: a north–south valley. The portal stands at the origin on a
 * flattened architectural site, turned −0.16 rad against the valley axis
 * (the "impossible" skew). The camera journey travels south→north
 * (+z → −z), threads the portal passage, and ends looking up the valley
 * where the river winds toward a rim of hills.
 */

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

/** Valley heightfield. Flattened at the portal site; river channel carved beyond it. */
export function terrainHeightAt(x: number, z: number): number {
  const ax = Math.abs(x);
  // Valley walls + far lateral rise.
  let h =
    -0.7 +
    Math.pow(smooth((ax - 24) / 72), 1.55) * 17 +
    smooth((ax - 140) / 200) * 22;
  // Gentle floor roll, growing away from the walkway.
  const rollAmp = 0.15 + 0.85 * smooth((ax - 10) / 34);
  h += rollAmp * (1.1 * vnoise(x * 0.045 + 3.1, z * 0.045 - 1.2) + 0.5 * vnoise(x * 0.13 - 8.2, z * 0.13 + 5.6));
  // Northern rim (the world the first reveal opens onto) …
  h += smooth((-z - 175) / 170) * (24 + 13 * (0.5 + 0.5 * vnoise(x * 0.012 + 9.4, z * 0.012 - 4.4)));
  // … and the southern hills behind the arrival.
  h += smooth((z - 80) / 190) * 10;
  // Architectural site: perfectly flat disc, blended out by r ≈ 68 m.
  const dSite = Math.hypot(x, z);
  h = lerp(SITE_H, h, smooth((dSite - 26) / 42));
  // River channel (only where it has emerged from behind the portal).
  if (z < -14) {
    const dd = Math.abs(x - riverCenterX(z));
    h -= 1.05 * smooth((8 - dd) / 8) * smooth((dSite - 30) / 34);
  }
  return h;
}

/** Water surface height along the river centreline. */
export function waterYAt(z: number): number {
  return terrainHeightAt(riverCenterX(z), z) + 0.5;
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
 * Arrival → Reveal → Approach → Crossing → First Reveal.
 * Position keys ride a believable eye height above the ground (portal
 * passage keys are portal-local, so the path threads the skewed opening
 * exactly); look keys stay on the structure until the crossing, then
 * release into the valley.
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
