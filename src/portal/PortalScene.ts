import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import {
  collectNamedMeshes,
  createInstancedFromMesh,
  isInPhotographedZone,
  loadPhotographedModel,
  PHOTOGRAPHED_ZONE,
  photographedGroundUrls,
  photographedHdriUrl,
  photographedModelUrl,
  placeObjectOnGround,
  type InstancePlacement,
  type PhotographedModelKind,
} from './photographedValley';

/**
 * THE FOLD — Milestone 05 (The Realism Pass).
 *
 * One continuous sculptural surface replaces the portal frame and the avenue.
 * A parametric sheet (custom BufferGeometry) runs from the arrival plain,
 * rises into an overhead canopy on the left, falls into valleys where the
 * garments rest, pleats, climbs a final crease, and curls back overhead at
 * the terminus. The diagonal Crease — a sharp ridge whose line drifts across
 * the surface — is the recurring signature. A single sun travels as the
 * visitor progresses; a small warm light rides the crease ahead of the camera.
 *
 * Porcelain on top of the sheet, soft black beneath it: crossing under the
 * first fold is crossing from one side of reality to the other.
 */

const PORCELAIN = new THREE.Color('#eae8e1');
const OFFWHITE = new THREE.Color('#f7f6f2');
const DARK_BG = new THREE.Color('#161616');
const APRON_LIGHT = new THREE.Color('#f2eee4');
const APRON_SHADE = new THREE.Color('#8f8a80');
const APRON_Y = -0.74;
/** Fixed physical sun direction: the key light keeps this offset from its
 *  target for the whole journey, so shadows never sweep arbitrarily. */
const SUN_OFFSET = new THREE.Vector3(14, 18, 18);
// Milestone 25: matched to the sky dome's own equator colour
// (canvas stops #eae3d3→#e0d7bf at v=0.5 ≈ #e3dbc6) so fogged terrain
// melts into the visible sky with no seam band.
const HORIZON_FOG = new THREE.Color('#e3dbc6');

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
/** smooth trapezoid envelope over s (distance travelled, s = -z) */
const env = (s: number, a: number, b: number, c: number, d: number) =>
  smooth((s - a) / (b - a)) * (1 - smooth((s - c) / (d - c)));

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlasterSet {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
}

/**
 * Tileable plaster/mineral texture set (colour + bump + roughness), painted
 * on canvases at load — no assets. Multi-octave tonal blotches, faint trowel
 * strokes and fine mineral grain, all drawn wrapped so the tile is seamless.
 * Roughness variation is correlated with the relief so light breaks naturally
 * across the surface instead of sliding uniformly.
 */
function plasterTextures(p: {
  base: string;
  light: string;
  dark: string;
  speckDark: string;
  speckLight: string;
  seed: number;
  size: number;
  anisotropy: number;
  roughBase: number;
}): PlasterSet {
  const S = p.size;
  const rand = mulberry32(p.seed);
  const blotches: { x: number; y: number; r: number; light: boolean; a: number }[] = [];
  for (let i = 0; i < 56; i++) {
    blotches.push({ x: rand() * S, y: rand() * S, r: 26 + rand() * rand() * S * 0.22, light: rand() > 0.5, a: 0.03 + rand() * 0.05 });
  }
  const strokes: { x: number; y: number; len: number; ang: number; a: number; light: boolean }[] = [];
  for (let i = 0; i < 170; i++) {
    strokes.push({ x: rand() * S, y: rand() * S, len: 14 + rand() * 70, ang: rand() * Math.PI, a: 0.015 + rand() * 0.03, light: rand() > 0.5 });
  }
  const specks: { x: number; y: number; s: number; light: boolean; a: number }[] = [];
  const nSpeck = S >= 1024 ? 30000 : 14000;
  for (let i = 0; i < nSpeck; i++) {
    specks.push({ x: rand() * S, y: rand() * S, s: 0.7 + rand() * 1.5, light: rand() > 0.45, a: 0.02 + rand() * 0.055 });
  }
  const wrapped = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy);
  };

  function paint(mode: 'map' | 'bump' | 'rough') {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d')!;
    if (mode === 'map') ctx.fillStyle = p.base;
    else if (mode === 'bump') ctx.fillStyle = '#808080';
    else {
      const g = Math.round(p.roughBase * 255);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
    }
    ctx.fillRect(0, 0, S, S);

    for (const b of blotches) {
      const col = mode === 'map' ? (b.light ? p.light : p.dark) : mode === 'bump' ? (b.light ? '#ffffff' : '#000000') : (b.light ? '#f2f2f2' : '#8c8c8c');
      const al = mode === 'rough' ? b.a * 1.4 : b.a;
      wrapped((ox, oy) => {
        const bx = b.x + ox, by = b.y + oy;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, b.r);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = al;
        ctx.fillStyle = g;
        ctx.fillRect(bx - b.r, by - b.r, b.r * 2, b.r * 2);
      });
    }
    ctx.globalAlpha = 1;

    if (mode !== 'rough') {
      ctx.lineWidth = S > 512 ? 2 : 1;
      for (const st of strokes) {
        const col = mode === 'map' ? (st.light ? p.light : p.dark) : (st.light ? '#c4c4c4' : '#404040');
        ctx.globalAlpha = st.a * (mode === 'bump' ? 1.6 : 1);
        ctx.strokeStyle = col;
        const dx = Math.cos(st.ang) * st.len;
        const dy = Math.sin(st.ang) * st.len;
        wrapped((ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(st.x + ox, st.y + oy);
          ctx.lineTo(st.x + ox + dx, st.y + oy + dy);
          ctx.stroke();
        });
      }
      ctx.globalAlpha = 1;
    }

    for (const sp of specks) {
      const col = mode === 'map' ? (sp.light ? p.speckLight : p.speckDark) : mode === 'bump' ? (sp.light ? '#d8d8d8' : '#2e2e2e') : null;
      if (!col) continue;
      ctx.globalAlpha = sp.a * (mode === 'bump' ? 1.5 : 1);
      ctx.fillStyle = col;
      const xs = [sp.x];
      if (sp.x < 3) xs.push(sp.x + S);
      if (sp.x > S - 3) xs.push(sp.x - S);
      const ys = [sp.y];
      if (sp.y < 3) ys.push(sp.y + S);
      if (sp.y > S - 3) ys.push(sp.y - S);
      for (const x of xs) for (const y of ys) ctx.fillRect(x, y, sp.s, sp.s);
    }
    ctx.globalAlpha = 1;
    return c;
  }

  const mk = (mode: 'map' | 'bump' | 'rough') => {
    const t = new THREE.CanvasTexture(paint(mode));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = p.anisotropy;
    if (mode === 'map') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: mk('map'), bump: mk('bump'), rough: mk('rough') };
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface SlabSet { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture; }

/** Jointed mineral paving for the arrival forecourt: large warm-grey slabs
 *  with dark joints, tonal drift and fine grain — deliberately a different
 *  material family from the porcelain roof so ground and architecture read
 *  as separate elements of one place. */
function slabTextures(size: number, anisotropy: number): SlabSet {
  const rand = mulberry32(4242);
  const blotches: { x: number; y: number; r: number; light: boolean; a: number }[] = [];
  for (let i = 0; i < 44; i++) blotches.push({ x: rand() * size, y: rand() * size, r: 30 + rand() * rand() * size * 0.3, light: rand() > 0.5, a: 0.04 + rand() * 0.05 });
  const specks: { x: number; y: number; s: number; l: boolean }[] = [];
  for (let i = 0; i < 12000; i++) specks.push({ x: rand() * size, y: rand() * size, s: 0.7 + rand() * 1.6, l: rand() > 0.5 });
  function paint(mode: 'map' | 'bump' | 'rough') {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = mode === 'map' ? '#968f80' : mode === 'bump' ? '#808080' : 'rgb(238,238,238)';
    ctx.fillRect(0, 0, size, size);
    for (const b of blotches) {
      const col = mode === 'map' ? (b.light ? '#b3ab9c' : '#6f6a5e') : mode === 'bump' ? (b.light ? '#ffffff' : '#000000') : (b.light ? '#f4f4f4' : '#8c8c8c');
      for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(b.x + ox, b.y + oy, 0, b.x + ox, b.y + oy, b.r);
        g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = b.a; ctx.fillStyle = g;
        ctx.fillRect(b.x + ox - b.r, b.y + oy - b.r, b.r * 2, b.r * 2);
      }
    }
    ctx.globalAlpha = 1;
    for (const sp of specks) {
      ctx.globalAlpha = 0.05 + (sp.s * 0.02);
      ctx.fillStyle = mode === 'map' ? (sp.l ? '#c9c2b2' : '#555146') : mode === 'bump' ? (sp.l ? '#d8d8d8' : '#3a3a3a') : '#9a9a9a';
      if (mode !== 'rough' || sp.l) ctx.fillRect(sp.x, sp.y, sp.s, sp.s);
    }
    ctx.globalAlpha = 1;
    // slab joints: half-tile grid + tile edges (wraps seamlessly)
    const jc = mode === 'map' ? '#57534a' : mode === 'bump' ? '#141414' : '#cfcfcf';
    ctx.strokeStyle = jc; ctx.lineWidth = size > 512 ? 9 : 5;
    for (const q of [0, size / 2, size]) {
      ctx.beginPath(); ctx.moveTo(q, 0); ctx.lineTo(q, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, q); ctx.lineTo(size, q); ctx.stroke();
    }
    return c;
  }
  const mk = (mode: 'map' | 'bump' | 'rough') => {
    const t = new THREE.CanvasTexture(paint(mode));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy;
    if (mode === 'map') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: mk('map'), bump: mk('bump'), rough: mk('rough') };
}

export interface ProjectedItem {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  rise: number; // 0 = lying in the fold, 1 = standing upright facing visitor
  tiltX: number; // deg
  tiltY: number; // deg
  attention: number; // discovery garment only: 0 unseen → 1 fully noticed
}

interface Alcove {
  anchor: THREE.Vector3;
  normal: THREE.Vector3;
}

export class PortalScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private container: HTMLElement;
  private raf = 0;
  private disposed = false;
  private readyFired = false;
  private onReady?: () => void;
  private isMobile: boolean;
  private finePointer: boolean;

  private alcoves: Alcove[] = [];
  private projectCallback: ((items: ProjectedItem[]) => void) | null = null;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private skyMat: THREE.MeshBasicMaterial | null = null;
  private skyTexture: THREE.Texture | null = null;
  private windUniform = { value: 0 };
  private contactMat: THREE.MeshBasicMaterial | null = null;
  private contactShadows: THREE.Mesh[] = [];
  // Milestone 30: photographed-valley prototype. Procedural instances that
  // fall inside the prototype zone are recorded per system and zero-scaled
  // only after the matching scanned asset has loaded (fallback-safe swap).
  private photographedGroup = new THREE.Group();
  private pvZoneInstances = new Map<string, { mesh: THREE.InstancedMesh; index: number }[]>();
  private pvEnvFactor = 1;
  private apronMat: THREE.MeshStandardMaterial | null = null;
  private recessMat: THREE.MeshStandardMaterial | null = null;
  private ao1: Float32Array | null = null;
  private colorPrelude = -1;
  private tmpTarget = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private attPoint = new THREE.Vector3(0, 1, -14);
  private attInit = false;
  private discoveryAtt = 0;
  private discoveryFocus = false;
  private tmpDir = new THREE.Vector3();
  private tmpHit = new THREE.Vector3();

  private pointer = { x: 0, y: 0 };
  private pointerSmooth = { x: 0, y: 0 };
  private crossing = 0;
  private worldProgress = 0;
  private lookTarget = new THREE.Vector3(0, 3.1, 0);
  private prelude = 0;
  private journeyU = 0;
  private uPre = 0;
  private uCross = 0;
  private journeyPos = new THREE.Vector3(0, 3.55, 40);
  private journeyLook = new THREE.Vector3(0, 2.35, -32);
  private journeyKeys: { u: number; arc: number; pos: THREE.Vector3; look: THREE.Vector3 }[] = [];
  private arcPosTan: THREE.Vector3[] = [];
  private arcLookTan: THREE.Vector3[] = [];
  private scrollTan: number[] = [];
  private lastTime = performance.now();
  private foldGeo: THREE.BufferGeometry | null = null;
  private gridNX = 0;
  private gridNZ = 0;
  private vLat: Int32Array | null = null;
  private vOff: Float32Array | null = null;

  private static readonly HALF_W = 15;
  private static readonly Z_FRONT = 48;
  private static readonly Z_BACK = -112;

  constructor(container: HTMLElement, opts: { onReady?: () => void } = {}) {
    this.container = container;
    this.onReady = opts.onReady;
    this.isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.finePointer = window.matchMedia('(pointer: fine)').matches;
    this.buildJourneyKeys();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.6 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Milestone 25 photographic experiment (live-browser A/B, see README):
    // ?tone=agx or ?tone=neutral overrides the ACES default for comparison.
    // No cost on the default path beyond one query parse at startup.
    const toneParam = new URLSearchParams(window.location.search).get('tone');
    if (toneParam === 'agx') this.renderer.toneMapping = THREE.AgXToneMapping;
    else if (toneParam === 'neutral') this.renderer.toneMapping = THREE.NeutralToneMapping;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.display = 'block';

    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 54 : 44, 1, 0.1, 420);
    this.camera.position.copy(this.journeyPos);
    this.lookTarget.copy(this.journeyLook);

    this.scene.background = PORCELAIN.clone();
    this.scene.fog = new THREE.Fog(PORCELAIN.clone(), 70, 340);

    this.hemiLight = new THREE.HemisphereLight(OFFWHITE, new THREE.Color('#8f897c'), 0.10);
    this.scene.add(this.hemiLight);

    // photographic sky environment (PMREM from a tiny custom scene) so the
    // porcelain answers grazing light like a real mineral surface
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skyTex = this.createSkyTexture();
      envScene.add(new THREE.Mesh(
        new THREE.SphereGeometry(50, 16, 12),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide }),
      ));
      // Milestone 25: the env sun was only 2.2x the sky canvas (max 1.0) —
      // real sun/sky luminance ratio is orders higher, so the PMREM
      // environment carried almost no directional highlight and the
      // porcelain answered light like matte CAD plastic. x6 restores a
      // defined specular sun while staying far from HDR extremes.
      const sunCol = new THREE.Color('#ffedd0').multiplyScalar(6.0);
      const sunCard = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 16),
        new THREE.MeshBasicMaterial({ map: dotTexture(), color: sunCol, transparent: true, depthWrite: false }),
      );
      sunCard.position.set(17.7, 22.8, 22.8); // SUN_OFFSET × 1.27 — env sun and shadow sun agree
      sunCard.lookAt(0, 0, 0);
      envScene.add(sunCard);
      this.scene.environment = pmrem.fromScene(envScene, 0.06).texture;
      this.scene.environmentIntensity = 0.5;
      pmrem.dispose();
    } catch {
      // environment is an enhancement; the lights alone still carry the scene
    }

    // the sun — travels with the visitor's progress
    this.keyLight = new THREE.DirectionalLight(new THREE.Color('#fff1da'), 2.4);
    this.keyLight.position.set(9, 14, 11);
    this.keyLight.castShadow = true;
    const sz = this.isMobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(sz, sz);
    Object.assign(this.keyLight.shadow.camera, { left: -24, right: 24, top: 28, bottom: -16, near: 2, far: 95 });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0002;
    this.keyLight.shadow.normalBias = 0.045;
    this.keyLight.shadow.radius = this.isMobile ? 3 : 4;
    this.keyLight.target.position.set(0, 1, -6);
    this.scene.add(this.keyLight, this.keyLight.target);

    // cool sky fill from the opposite side — photographic modelling light
    this.fillLight = new THREE.DirectionalLight(new THREE.Color('#dfe8f2'), 0.28);
    this.fillLight.position.set(-14, 9, -4);
    this.fillLight.target.position.set(0, 1, -20);
    this.scene.add(this.fillLight, this.fillLight.target);

    // visible sky dome — the same canvas that feeds the PMREM environment,
    // so sky and light are one coherent atmosphere
    this.skyMat = new THREE.MeshBasicMaterial({ map: this.createSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);
    // no sun sprite: the directional light and its shadows carry the sun

    // Milestone 30: scanned-asset group + genuine HDRI environment. The
    // painted sky above stays the visible sky (brand/fog continuity); the
    // HDRI replaces only the PMREM environment when it arrives, and the
    // procedural sky PMREM remains the fallback if it never does.
    this.photographedGroup.name = 'photographed-valley';
    this.scene.add(this.photographedGroup);
    this.loadPhotographedEnvironment();

    this.buildFold();
    // Lazy scanned-asset swap for the prototype zone (see buildFold: the
    // ground patch is created there; vegetation/rocks follow here).
    this.loadPhotographedValley();

    this.resize();
    window.addEventListener('resize', this.resize);
    this.setJourney(0, 0, 0);
    this.loop();
  }

  // ------------------------------------------------------------ THE SURFACE

  private creaseX(s: number) {
    return -2 - s * 0.085;
  }

  private creaseAmp(s: number) {
    return (
      0.5 * env(s, 2, 6, 18, 24) + // ground fold beneath the roof (the roof carries the Crease now)
      1.25 * env(s, 24, 29, 40, 47) + // valley one
      0.55 * env(s, 42, 46, 52, 57) + // pleats quieten it
      1.5 * env(s, 55, 60, 68, 75) + // valley two
      2.6 * env(s, 68, 73, 79, 84) + // the great crease pass
      0.7 * env(s, 82, 86, 92, 98) // valley three, precise and small
    );
  }

  /**
   * Height of the one continuous surface at (x, z). s = -z = distance travelled.
   * `d` is approach deformation (0 = stillness, 1 = fully formed world):
   * during the Endless Approach the canopy rises monumental, the Crease gains
   * relief and distant folds emerge. At d=1 this is exactly the approved
   * Milestone 03 geometry.
   */
  private surfaceHeight(x: number, z: number, d = 1) {
    const s = -z;
    const hw = PortalScene.HALF_W;
    const ax = Math.abs(x) / hw;
    let h = 0;

    // gentle arrival undulation, only toward the far edges
    h += 0.35 * Math.sin(x * 0.12) * Math.cos(z * 0.06) * smooth((Math.abs(x) - 6) / 8);

    // distant fold formations emerging from the plain (the approach disturbance)
    const far = env(s, 34, 52, 74, 96);
    if (far > 0.001 && d > 0.001) {
      h += d * far * 1.9 * (0.6 + 0.4 * Math.sin(x * 0.07 + 1.3)) * smooth((Math.abs(x) - 3) / 7);
    }

    // Milestone 15: the overhead canopy is now a separate monumental roof
    // pavilion (roofHeight/buildFold) — the sheet stays ground here so the
    // roof reads as architecture against landscape, not as terrain.

    // valleys — edges rise to cradle the path; garments rest in them
    const relief = 0.4 + 0.6 * d;
    h += relief * env(s, 24, 30, 38, 46) * Math.pow(ax, 3) * (x < 0 ? 6.5 : 4.8);
    h += relief * env(s, 54, 60, 68, 76) * Math.pow(ax, 3) * (x > 0 ? 7.2 : 5.0);
    h += relief * env(s, 80, 85, 90, 96) * Math.pow(ax, 3) * (x < 0 ? 5.5 : 4.2);
    // valley floors dip slightly below the arrival plain
    h -= relief * 0.55 * env(s, 26, 32, 36, 44) * (1 - ax);
    h -= relief * 0.4 * env(s, 56, 62, 66, 74) * (1 - ax);

    // pleated tension zone (Gym Culture state) — repeated folds across the path
    const pleat = env(s, 40, 44, 50, 56);
    if (pleat > 0.001) {
      const f = (x * 0.55 + 20) % 1;
      const tri = 1 - Math.abs(f - 0.5) * 2;
      h += (0.3 + 0.7 * d) * pleat * 1.15 * tri * (1 - ax * 0.55);
    }

    // THE CREASE — sharp diagonal ridge, its line drifting across the sheet.
    // In stillness it is the faintest first sign: a hairline of relief.
    const xc = this.creaseX(s);
    const ridge = Math.max(0, 1 - Math.abs(x - xc) / 2.4);
    h += ridge * this.creaseAmp(s) * (0.1 + 0.9 * d);

    // architectural reveals and stiffening bands, carved into the sheet
    // itself so they deform with it through the approach: transverse joints
    // every 9m, longitudinal seams offset from the path, and broad shallow
    // structural swells every 16m. These give the surface built scale —
    // panel rhythm and shadow lines — without applied decoration.
    const rS = (((s - 1) % 9) + 9) % 9;
    const dS = Math.min(rS, 9 - rS);
    h -= (1 - smooth(dS / 0.42)) * 0.038;
    const rX = (((x - 1.5) % 6) + 6) % 6;
    const dX = Math.min(rX, 6 - rX);
    h -= (1 - smooth(dX / 0.3)) * 0.02 * (1 - ax * 0.4);
    const rB = (((s - 2) % 16) + 16) % 16;
    const dB = Math.min(rB, 16 - rB);
    h += (1 - smooth(dB / 1.35)) * 0.085 * (0.45 + 0.55 * (1 - ax));

    // terminus curl — the surface rises and tips back overhead: the loop closes
    const curl = smooth((s - 92) / 16);
    h += (0.45 + 0.55 * d) * curl * curl * 17 * (0.72 + 0.28 * smooth((4 - x) / 12));

    return h;
  }

  private surfaceNormal(x: number, z: number) {
    const e = 0.35;
    const dx = this.surfaceHeight(x + e, z) - this.surfaceHeight(x - e, z);
    const dz = this.surfaceHeight(x, z + e) - this.surfaceHeight(x, z - e);
    return new THREE.Vector3(-dx / (2 * e), 1, -dz / (2 * e)).normalize();
  }

  /** One sky for both jobs: the visible dome and the PMREM environment are
   *  generated from the same canvas, so the light answering the porcelain
   *  is the sky the visitor sees. Warm horizon melt, faint stratocumulus. */
  private createSkyTexture() {
    if (this.skyTexture) return this.skyTexture;
    // Visual Realism Rescue: the sky was a 1024x1024 gradient stretched
    // around a sphere — a painted backdrop. 2048 wide doubles horizontal
    // detail; cloud count/alpha up; a soft warm horizon glow (uniform in
    // azimuth, so no sun-alignment risk) lifts the melt line. The same
    // canvas feeds the PMREM environment, so sky and light stay coherent.
    const W = 2048; const H = 1024;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#eef0ea'); g.addColorStop(0.42, '#eae3d3');
    g.addColorStop(0.54, '#e0d7bf'); g.addColorStop(0.62, '#c9bb9c'); g.addColorStop(1, '#8d8676');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rand = mulberry32(2027);
    for (let i = 0; i < 64; i++) {
      const cy = 60 + rand() * 560; const cw = 180 + rand() * 560; const ch = 10 + rand() * 30;
      const col: string = rand() > 0.45 ? '#ffffff' : '#8d8676';
      const cx0 = rand() * W;
      ctx.save(); ctx.globalAlpha = 0.05 + rand() * 0.07; ctx.fillStyle = col;
      ctx.shadowColor = col; ctx.shadowBlur = 60;
      for (const ox of [-W, 0, W]) { ctx.beginPath(); ctx.ellipse(cx0 + ox, cy, cw, ch, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    const hg = ctx.createLinearGradient(0, H * 0.5 - 90, 0, H * 0.5 + 90);
    hg.addColorStop(0, 'rgba(255,244,220,0)');
    hg.addColorStop(0.5, 'rgba(255,244,220,0.20)');
    hg.addColorStop(1, 'rgba(255,244,220,0)');
    ctx.fillStyle = hg; ctx.fillRect(0, H * 0.5 - 90, W, 180);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
    this.skyTexture = tex;
    return tex;
  }

  /** Height of the monumental folded roof pavilion (Milestone 15): a
   *  folded plate over the crossing — rising toward the back-left, its
   *  diagonal Crease sweeping across the span. The sheet below is ground;
   *  this is roof, carried on fins and columns (see buildFold). */
  private roofHeight(x: number, z: number) {
    const u = clamp01((2 - z) / 32); // 0 front edge -> 1 back edge
    const v = clamp01((x + 19) / 34); // 0 left -> 1 right
    let h = lerp(9.0, 13.5, u) + lerp(3.2, -1.2, v);
    const xc = lerp(6, -10, u);
    const dc = (x - xc) / 2.4;
    h += 2.3 * Math.exp(-dc * dc);
    const xv = xc + 7; const dv = (x - xv) / 3.2;
    h -= 0.9 * Math.exp(-dv * dv);
    h += 0.7 * Math.sin(v * Math.PI);
    return h;
  }

  /** Deterministic value noise in [-1, 1] — breaks the sine regularity
   *  of the terrain contours (Milestone 17). */
  private vnoise(x: number, z: number) {
    const xi = Math.floor(x); const zi = Math.floor(z);
    const xf = x - xi; const zf = z - zi;
    const hh = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const u = xf * xf * (3 - 2 * xf); const v = zf * zf * (3 - 2 * zf);
    return (lerp(lerp(hh(xi, zi), hh(xi + 1, zi), u), lerp(hh(xi, zi + 1), hh(xi + 1, zi + 1), u), v)) * 2 - 1;
  }

  /** Natural terrain: rolling land flattened at the architectural site,
   *  rising to a hill rim at distance. Base level -0.68 meets the sheet's
   *  foundation walls (skirt bottoms at APRON_Y). */
  private terrainHeight(x: number, z: number) {
    const dx = Math.max(Math.abs(x) - 30, 0);
    const dzc = z > 55 ? z - 55 : (z < -50 ? -50 - z : 0);
    const dSite = Math.hypot(dx, dzc);
    const flat = smooth((dSite - 4) / 36);
    let h = 2.4 * Math.sin(x * 0.021 + 1.7) * Math.cos(z * 0.017 - 0.6)
      + 1.15 * Math.sin(x * 0.052 - 0.4) * Math.sin(z * 0.044 + 2.1)
      + 0.4 * Math.sin(x * 0.15 + 0.8) * Math.cos(z * 0.12);
    h += 0.85 * this.vnoise(x * 0.075, z * 0.075) + 0.38 * this.vnoise(x * 0.21 + 13.7, z * 0.21 - 7.3);
    h *= flat;
    // Milestone 21: the rim is value noise sampled on a circle (cos/sin),
    // so the silhouette is seamless around the horizon — no repeating
    // sine lobes, no visible ring rhythm. Height range matches the old rim.
    const r = Math.hypot(x, z + 30);
    const th = Math.atan2(z + 30, x);
    const cs = Math.cos(th); const sn = Math.sin(th);
    const ridgeN = 0.62 * this.vnoise(2.7 + cs * 2.3, 5.1 + sn * 2.3)
      + 0.28 * this.vnoise(8.4 + cs * 5.2, 1.9 + sn * 5.2)
      + 0.14 * this.vnoise(0.6 + cs * 11.0, 9.3 + sn * 11.0);
    const ridgeR = r - 14 * this.vnoise(4.2 + cs * 2.0, 7.7 + sn * 2.0) - 6 * this.vnoise(1.3 + cs * 4.6, 3.4 + sn * 4.6);
    const hills = smooth((ridgeR - 148) / 135) * Math.max(0, 12 + 11 * ridgeN);
    return -0.68 + h + hills;
  }

  private buildFold() {
    const NX = this.isMobile ? 52 : 72;
    const NZ = this.isMobile ? 200 : 272;
    this.gridNX = NX;
    this.gridNZ = NZ;
    const zF = PortalScene.Z_FRONT;
    const zB = PortalScene.Z_BACK;
    const HW = PortalScene.HALF_W;
    const latX = (i: number) => -HW + (2 * HW * i) / NX;
    const latZ = (j: number) => zF + ((zB - zF) * j) / NZ;

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const vLatArr: number[] = [];
    const vOffArr: number[] = [];
    const push = (i: number, j: number, yOff = 0) => {
      const x = latX(i);
      const z = latZ(j);
      positions.push(x, 0, z);
      uvs.push((x + HW) * 0.15, -z * 0.15 - yOff * 0.15);
      colors.push(1, 1, 1);
      vLatArr.push(j * (NX + 1) + i);
      vOffArr.push(yOff);
    };
    const quad = (i: number, j: number) => {
      push(i, j); push(i + 1, j); push(i, j + 1);
      push(i + 1, j); push(i + 1, j + 1); push(i, j + 1);
    };
    // porcelain face, then the soft-black underside — one geometry, two
    // material groups, with vertex-colour ambient occlusion grounding every
    // valley and crease (recomputed from surface concavity with the shape)
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) quad(i, j);
    const sheetCount = positions.length / 3;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) quad(i, j);

    // material edge: the sheet has thickness, so it never reads as paper
    const SKIRT = -1.3;
    const strip = (fixed: 'i' | 'j', at: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const a: [number, number] = fixed === 'i' ? [at, k] : [k, at];
        const b: [number, number] = fixed === 'i' ? [at, k + 1] : [k + 1, at];
        push(a[0], a[1]); push(b[0], b[1]); push(a[0], a[1], SKIRT);
        push(b[0], b[1]); push(b[0], b[1], SKIRT); push(a[0], a[1], SKIRT);
      }
    };
    strip('i', 0, NZ); // left edge
    strip('i', NX, NZ); // right edge
    strip('j', NZ, NX); // back edge — foundation wall beneath the terminus curl
    const skirtCount = positions.length / 3 - sheetCount * 2;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.addGroup(0, sheetCount, 0);
    geo.addGroup(sheetCount, sheetCount, 1);
    geo.addGroup(sheetCount * 2, skirtCount, 2);
    this.foldGeo = geo;
    this.vLat = new Int32Array(vLatArr);
    this.vOff = new Float32Array(vOffArr);
    this.setupFoldMorph(geo);

    const maxAniso = Math.min(this.isMobile ? 8 : 16, this.renderer.capabilities.getMaxAnisotropy() || 8);
    const TS = this.isMobile ? 512 : 1024;
    const porc = plasterTextures({ base: '#e9e6dd', light: 'rgb(255,252,244)', dark: 'rgb(174,166,148)', speckDark: '#8f897b', speckLight: '#ffffff', seed: 101, size: TS, anisotropy: maxAniso, roughBase: 0.88 });
    const under = plasterTextures({ base: '#2a2825', light: 'rgb(74,70,64)', dark: 'rgb(14,13,12)', speckDark: '#100f0e', speckLight: '#555149', seed: 707, size: TS, anisotropy: maxAniso, roughBase: 0.82 });

    const topMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: porc.map,
      bumpMap: porc.bump,
      bumpScale: 0.15,
      roughnessMap: porc.rough,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.75,
      vertexColors: true,
      side: THREE.FrontSide,
    });
    const underMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: under.map,
      bumpMap: under.bump,
      bumpScale: 0.22,
      roughnessMap: under.rough,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.5,
      vertexColors: true,
      side: THREE.BackSide,
    });
    const roofTopMat = new THREE.MeshStandardMaterial({
      map: porc.map.clone(), bumpMap: porc.bump.clone(), bumpScale: 0.12,
      roughnessMap: porc.rough.clone(), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.65,
    });
    const roofUnderMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cfc9bd'),
      map: under.map.clone(), bumpMap: under.bump.clone(), bumpScale: 0.18,
      roughnessMap: under.rough.clone(), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.4,
    });
    for (const rt of [roofTopMat.map, roofTopMat.bumpMap, roofTopMat.roughnessMap, roofUnderMat.map, roofUnderMat.bumpMap, roofUnderMat.roughnessMap]) {
      if (rt) rt.needsUpdate = true;
    }
    const edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6e695f'),
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.45,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, [topMat, underMat, edgeMat]);
    if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = this.prelude;
    this.updateDeform(this.prelude);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // ground apron: the structure sits in a landscape and casts its
    // shadow on it, instead of floating in a void
    const apronTex = porc.map.clone();
    apronTex.repeat.set(56, 56);
    apronTex.needsUpdate = true;
    const apronRough = porc.rough.clone();
    apronRough.repeat.set(56, 56);
    apronRough.needsUpdate = true;
    const apronBump = porc.bump.clone();
    apronBump.repeat.set(56, 56);
    apronBump.needsUpdate = true;
    this.apronMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: apronTex,
      roughnessMap: apronRough,
      bumpMap: apronBump,
      bumpScale: 0.08,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.65,
    });
    const apron = new THREE.Mesh(new THREE.CircleGeometry(280, 48), this.apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -6.5; // underlay only, below every terrain undulation — horizon filler beyond the land
    apron.receiveShadow = true;
    this.scene.add(apron);

    // ---- Milestone 14 site: jointed mineral forecourt, lateral terraces,
    // distant ridge, threshold platform. The arrival plain of the sheet is
    // dressed as paving; beyond the sheet edges the apron falls away and
    // the terraces hold the landscape lines that give the Fold its site.
    const slab = slabTextures(this.isMobile ? 512 : 1024, maxAniso);
    slab.map.repeat.set(3, 10); slab.bump.repeat.set(3, 10); slab.rough.repeat.set(3, 10);
    const foreMat = new THREE.MeshStandardMaterial({
      map: slab.map, bumpMap: slab.bump, bumpScale: 0.1,
      roughnessMap: slab.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.4,
    });
    const foreGeo = new THREE.PlaneGeometry(18, 60, 20, 56);
    foreGeo.rotateX(-Math.PI / 2);
    {
      const fp = foreGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let vi = 0; vi < fp.count; vi++) {
        const wx = fp.getX(vi); const wz = fp.getZ(vi) + 18;
        fp.setY(vi, Math.max(0.055, this.surfaceHeight(wx, wz, 1) + 0.045));
      }
      foreGeo.computeVertexNormals();
    }
    const forecourt = new THREE.Mesh(foreGeo, foreMat);
    forecourt.position.set(0, 0, 18);
    forecourt.receiveShadow = true;
    this.scene.add(forecourt);

    const stoneBump = under.bump.clone();
    stoneBump.repeat.set(24, 1); stoneBump.needsUpdate = true;
    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a564e'), bumpMap: stoneBump, bumpScale: 0.06,
      roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35, side: THREE.DoubleSide,
    });
    // Milestone 21: terraces rebuilt as ground-following retaining walls —
    // battered front face, level cap, ends tapering into the land, base
    // shaded by vertex colour — replacing the plain boxes. The old
    // cylindrical "ridge" is removed: the terrain's own noise rim (see
    // terrainHeight) now carries the horizon.
    const terrTex = slab.map.clone(); terrTex.repeat.set(1, 1); terrTex.needsUpdate = true;
    const terrBumpT = slab.bump.clone(); terrBumpT.repeat.set(1, 1); terrBumpT.needsUpdate = true;
    const terraceMat = new THREE.MeshStandardMaterial({
      map: terrTex, bumpMap: terrBumpT, bumpScale: 0.07, color: new THREE.Color('#a39c8e'),
      roughness: 0.96, metalness: 0.0, envMapIntensity: 0.35, vertexColors: true, side: THREE.DoubleSide,
    });
    for (const sx of [-24.3, 24.3]) {
      const sgn = sx < 0 ? -1 : 1;
      const zSegs = 30; const zA = 57; const zB = -61;
      const prof: [number, number, number][] = []; // z, groundY, topY
      let smoothTop = 0;
      for (let k = 0; k <= zSegs; k++) {
        const z = zA + ((zB - zA) * k) / zSegs;
        const gy = this.terrainHeight(sx, z);
        const endFade = Math.min(1, Math.min(k, zSegs - k) / 5);
        const target = gy + 1.02 * endFade;
        smoothTop = k === 0 ? target : smoothTop + (target - smoothTop) * 0.45;
        prof.push([z, gy, smoothTop]);
      }
      const tp3: number[] = []; const tuv3: number[] = []; const tc3: number[] = []; const tidx3: number[] = [];
      prof.forEach(([z, gy, topY], k) => {
        const pts: [number, number, number][] = [ // [x, y, shade]
          [sx - sgn * 0.8, gy - 0.35, 0.62],
          [sx - sgn * 0.8, topY, 1.0],
          [sx, topY, 1.0],
          [sx + sgn * 0.55, gy - 0.3, 0.66],
        ];
        for (const [px, py, sh] of pts) {
          tp3.push(px, py, z);
          tuv3.push(z * 0.16, py * 0.16);
          tc3.push(sh, sh, sh);
        }
        if (k < zSegs) {
          const a = k * 4; const b = a + 4;
          for (let f = 0; f < 3; f++) tidx3.push(a + f, b + f, a + f + 1, b + f, b + f + 1, a + f + 1);
        }
      });
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(tp3, 3));
      tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv3, 2));
      tg.setAttribute('color', new THREE.Float32BufferAttribute(tc3, 3));
      tg.setIndex(tidx3); tg.computeVertexNormals();
      const terrace = new THREE.Mesh(tg, terraceMat);
      terrace.castShadow = true; terrace.receiveShadow = true;
      this.scene.add(terrace);
    }

    const threshMap = slab.map.clone(); threshMap.repeat.set(3, 2); threshMap.needsUpdate = true;
    const threshBump = slab.bump.clone(); threshBump.repeat.set(3, 2); threshBump.needsUpdate = true;
    const threshold = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.78, 5.5),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#8d877b'), map: threshMap, bumpMap: threshBump, bumpScale: 0.08, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.4 }),
    );
    threshold.position.set(0.2, -0.31, -14.5);
    threshold.castShadow = true; threshold.receiveShadow = true;
    this.scene.add(threshold);

    // ---- Natural terrain (M15): rolling land flattened at the site,
    // rising to a hill rim; vertex-colour grass/earth mosaic.
    {
      const terrGeo = new THREE.PlaneGeometry(560, 560, this.isMobile ? 128 : 192, this.isMobile ? 128 : 192);
      terrGeo.rotateX(-Math.PI / 2);
      const tp = terrGeo.getAttribute('position') as THREE.BufferAttribute;
      const tCols = new Float32Array(tp.count * 3);
      const cGrass = new THREE.Color('#6f7f57'); const cDry = new THREE.Color('#9c9478');
      const cEarth = new THREE.Color('#877b67'); const cHill = new THREE.Color('#5f7160');
      const cTmp = new THREE.Color();
      for (let vi = 0; vi < tp.count; vi++) {
        const wx = tp.getX(vi); const wz = tp.getZ(vi) - 30;
        const h = this.terrainHeight(wx, wz);
        tp.setY(vi, h);
        const n = 0.5 + 0.5 * this.vnoise(wx * 0.045 + 7.1, wz * 0.045 - 3.4);
        const n2 = 0.5 + 0.5 * this.vnoise(wx * 0.16 - 11.2, wz * 0.16 + 5.9);
        cTmp.lerpColors(cGrass, cDry, Math.min(1, n * 0.8 + n2 * 0.3));
        const slope = Math.hypot(this.terrainHeight(wx + 1.5, wz) - h, this.terrainHeight(wx, wz + 1.5) - h);
        cTmp.lerp(cEarth, Math.min(1, Math.max(0, (slope - 0.5) * 1.5)) * (0.35 + 0.4 * n2));
        if (h < -1.2) cTmp.lerp(cHill, Math.min(1, (-h - 1.2) / 6) * 0.35); // moisture-dark low ground
        const siteD = Math.hypot(Math.max(Math.abs(wx) - 30, 0), wz > 55 ? wz - 55 : (wz < -50 ? -50 - wz : 0));
        const siteF = smooth((siteD - 4) / 36);
        cTmp.lerp(cEarth, (1 - siteF) * 0.55);
        if (h > 4) cTmp.lerp(cHill, Math.min(1, (h - 4) / 14) * 0.6);
        tCols[vi * 3] = cTmp.r; tCols[vi * 3 + 1] = cTmp.g; tCols[vi * 3 + 2] = cTmp.b;
      }
      terrGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
      terrGeo.computeVertexNormals();
      const terrBump = under.bump.clone(); terrBump.repeat.set(90, 90); terrBump.anisotropy = maxAniso; terrBump.needsUpdate = true;
      const detC = document.createElement('canvas'); detC.width = detC.height = 512;
      const dctx = detC.getContext('2d')!;
      dctx.fillStyle = '#c9c3b6'; dctx.fillRect(0, 0, 512, 512);
      const detRand = mulberry32(99);
      // Visual Realism Rescue: large soft tonal patches beneath the grain,
      // so the tile stops reading as uniform repeating speckle at distance.
      for (let i = 0; i < 34; i++) {
        const bx = detRand() * 512; const by = detRand() * 512; const br = 40 + detRand() * 130;
        const pa = 0.10 + detRand() * 0.10;
        const col = detRand() > 0.5 ? 'rgba(232,224,204,1)' : 'rgba(148,138,116,1)';
        for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
          const pg = dctx.createRadialGradient(bx + ox, by + oy, 0, bx + ox, by + oy, br);
          pg.addColorStop(0, col); pg.addColorStop(1, 'rgba(0,0,0,0)');
          dctx.globalAlpha = pa; dctx.fillStyle = pg;
          dctx.fillRect(bx + ox - br, by + oy - br, br * 2, br * 2);
        }
      }
      dctx.globalAlpha = 1;
      for (let i = 0; i < 16000; i++) {
        const v = 150 + Math.floor(detRand() * 90);
        dctx.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
        dctx.globalAlpha = 0.25 + detRand() * 0.4;
        dctx.fillRect(detRand() * 512, detRand() * 512, 1 + detRand() * 2.5, 1 + detRand() * 2.5);
      }
      dctx.globalAlpha = 1;
      const terrDetail = new THREE.CanvasTexture(detC);
      terrDetail.wrapS = terrDetail.wrapT = THREE.RepeatWrapping;
      terrDetail.repeat.set(90, 90); terrDetail.colorSpace = THREE.SRGBColorSpace; terrDetail.anisotropy = maxAniso;
      const terrain = new THREE.Mesh(terrGeo, new THREE.MeshStandardMaterial({
        map: terrDetail, vertexColors: true, bumpMap: terrBump, bumpScale: 0.12, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.25,
      }));
      terrain.position.set(0, 0, -30);
      terrain.receiveShadow = true;
      this.scene.add(terrain);
      // Milestones 30/31: photographic ground patch over the corridor
      // (hidden until its CC0 PBR maps arrive; the terrain above remains
      // the fallback everywhere, including inside the zone).
      this.buildPhotographedGroundPatch(maxAniso);
    }

    // Composed vegetation (M16): clustered trees with tapered trunks,
    // three instanced branches each and six irregular canopy blobs along
    // them; shrubs in natural clusters at the terraces/foundations; grass
    // with density clearings and non-uniform tuft silhouettes. All placed
    // on the actual ground height (terrain, or sheet where inside it).
    {
      const rand = mulberry32(777);
      const dummy = new THREE.Object3D();
      const cGreen = new THREE.Color();
      const upV = new THREE.Vector3(0, 1, 0);
      const treePts: [number, number, number][] = [
        [19, 24, 1.45], [22.5, 19, 1.05], [16.5, 15, 0.85],
        [-20, 32, 1.25], [-24, 25, 0.95],
        [21, -6, 1.1], [-21, -16, 1.35], [19, -30, 1.2],
        [10.5, -44, 1.15],
        // Milestone 19: two framing trees join the planting — one west of
        // the pleat switchback as its backdrop, one beyond the eastern
        // shoulder bend for depth on the final approach.
        [-14, -52, 1.25], [26, -66, 1.3],
        [-26, -40, 1.4], [26, 36, 1.0], [-34, -62, 1.6], [34, -78, 1.5], [-18, -96, 1.3],
      ];
      // Milestone 21: clustered background planting — natural depth layers
      // beyond the hand-placed framing trees. Clusters stay clear of the
      // sheet corridor and pavilion sightlines, avoid steep ground, and
      // every tree is grounded on the terrain height below.
      {
        const clusterCenters: [number, number][] = [
          [34, 44], [-38, 30], [44, 8], [-42, -8], [38, -34], [-36, -44],
          [46, -58], [-48, -72], [30, -88], [-32, -100], [58, -30], [-58, -50],
          [20, -128], [-24, -134], [4, -150],
        ];
        for (const [ccx, ccz] of clusterCenters) {
          const nTree = 3 + Math.floor(rand() * 3);
          for (let i = 0; i < nTree; i++) {
            const tx = ccx + (rand() - 0.5) * 13;
            const tz = ccz + (rand() - 0.5) * 13;
            if (Math.abs(tx) < 19 && tz > -116 && tz < 50) continue; // corridor stays clear
            const slopeRise = Math.abs(this.terrainHeight(tx + 1.2, tz) - this.terrainHeight(tx - 1.2, tz))
              + Math.abs(this.terrainHeight(tx, tz + 1.2) - this.terrainHeight(tx, tz - 1.2));
            if (slopeRise > 2.6) continue; // not on steep ground
            treePts.push([tx, tz, 0.9 + rand() * 0.8]);
          }
        }
      }
      // Milestone 22: individually grown character — three bent/leaning
      // trunk variants with per-instance bark tint, plus a kinked branch
      // variant, replacing the single straight trunk/branch templates.
      const TRUNK_BENDS: [number, number][] = [[0.38, -0.14], [-0.22, 0.42], [0.08, 0.1]];
      const mkTrunkGeo = (bendX: number, bendZ: number, topR: number) => {
        const g = new THREE.CylinderGeometry(topR, 0.32, 3.6, 7);
        g.translate(0, 1.8, 0);
        const tp = g.getAttribute('position') as THREE.BufferAttribute;
        for (let vi = 0; vi < tp.count; vi++) {
          const yy = tp.getY(vi) / 3.6;
          const f = yy * yy;
          tp.setX(vi, tp.getX(vi) + bendX * f);
          tp.setZ(vi, tp.getZ(vi) + bendZ * f);
        }
        g.computeVertexNormals();
        return g;
      };
      // Visual Realism Rescue: bark grain from the existing photographic
      // underside bump set — trunks/branches were perfectly smooth tubes.
      const barkBump = under.bump.clone(); barkBump.repeat.set(3, 2); barkBump.anisotropy = maxAniso; barkBump.needsUpdate = true;
      const trunkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffffff'), bumpMap: barkBump, bumpScale: 0.6, roughness: 1.0 });
      const branchMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#574b3e'), bumpMap: barkBump, bumpScale: 0.5, roughness: 1.0 });
      const trunkMeshes = [
        new THREE.InstancedMesh(mkTrunkGeo(TRUNK_BENDS[0][0], TRUNK_BENDS[0][1], 0.09), trunkMat, treePts.length),
        new THREE.InstancedMesh(mkTrunkGeo(TRUNK_BENDS[1][0], TRUNK_BENDS[1][1], 0.11), trunkMat, treePts.length),
        new THREE.InstancedMesh(mkTrunkGeo(TRUNK_BENDS[2][0], TRUNK_BENDS[2][1], 0.08), trunkMat, treePts.length),
      ];
      const trunkCounts = [0, 0, 0];
      const branchGeo = new THREE.CylinderGeometry(0.035, 0.09, 1, 6);
      branchGeo.translate(0, 0.5, 0);
      const branchGeoB = branchGeo.clone();
      {
        const bp = branchGeoB.getAttribute('position') as THREE.BufferAttribute;
        for (let vi = 0; vi < bp.count; vi++) {
          const by = bp.getY(vi);
          if (by > 0.45) bp.setX(vi, bp.getX(vi) + (by - 0.45) * 0.4);
        }
        branchGeoB.computeVertexNormals();
      }
      const branchMeshes = [
        new THREE.InstancedMesh(branchGeo, branchMat, treePts.length * 4),
        new THREE.InstancedMesh(branchGeoB, branchMat, treePts.length * 4),
      ];
      const branchCounts = [0, 0];
      // Milestone 21: three displaced-canopy variants (different seeds and
      // squash) so no two trees repeat a silhouette. The original sixteen
      // keep the rich detail-2 canopy on desktop; background planting uses
      // the lighter variants.
      const mkCanopyGeo = (seed: number, detail: number, squash: number) => {
        // Visual Realism Rescue: weld duplicated polyhedron vertices so
        // normals can be smooth. Faceted icosphere "balls" were the single
        // loudest low-poly tell; displacement/gradient math is unchanged.
        const g = mergeVertices(new THREE.IcosahedronGeometry(1.5, detail));
        const cp = g.getAttribute('position') as THREE.BufferAttribute;
        const vv = new THREE.Vector3();
        // Milestone 25: per-vertex crown gradient (dark interior → lit top,
        // riding the same grain hash as the displacement) so facets stop
        // responding uniformly — the low-poly CGI tell. Silhouette unchanged.
        const cols = new Float32Array(cp.count * 3);
        for (let vi = 0; vi < cp.count; vi++) {
          vv.set(cp.getX(vi), cp.getY(vi), cp.getZ(vi)).normalize();
          const sr = Math.sin(vv.x * 12.9898 + vv.y * 78.233 + vv.z * 37.719 + seed) * 43758.5453;
          const grain = 0.94 + (sr - Math.floor(sr)) * 0.12;
          const lump = 0.9 + 0.2 * Math.sin(vv.x * 3.4 + seed) * Math.sin(vv.y * 2.9 + seed * 2.1) + 0.11 * Math.sin(vv.z * 5.3 - seed);
          const rr = 1.5 * lump * grain;
          cp.setXYZ(vi, vv.x * rr, vv.y * rr * squash, vv.z * rr);
          const sh = (0.60 + 0.40 * ((vv.y + 1) / 2)) * grain;
          cols[vi * 3] = sh; cols[vi * 3 + 1] = sh; cols[vi * 3 + 2] = sh;
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        g.computeVertexNormals();
        return g;
      };
      // Visual Realism Rescue: procedural leaf-cluster grain (soft clumps +
      // small rotated leaf dabs, tile-wrapped) so crowns read as foliage
      // masses with photographic grain instead of smooth plastic balls.
      // At distance it mip-averages away; close up it breaks the surface.
      const leafCanvas = document.createElement('canvas'); leafCanvas.width = leafCanvas.height = 512;
      const lctx = leafCanvas.getContext('2d')!;
      lctx.fillStyle = '#808080'; lctx.fillRect(0, 0, 512, 512);
      const leafRand = mulberry32(4711);
      for (let i = 0; i < 70; i++) {
        const bx = leafRand() * 512; const by = leafRand() * 512; const br = 30 + leafRand() * 80;
        const ba = 0.10 + leafRand() * 0.14;
        const bcol = leafRand() > 0.5 ? 'rgba(210,210,210,1)' : 'rgba(70,70,70,1)';
        for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
          const bg = lctx.createRadialGradient(bx + ox, by + oy, 0, bx + ox, by + oy, br);
          bg.addColorStop(0, bcol); bg.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.globalAlpha = ba; lctx.fillStyle = bg;
          lctx.fillRect(bx + ox - br, by + oy - br, br * 2, br * 2);
        }
      }
      lctx.globalAlpha = 1;
      for (let i = 0; i < 2600; i++) {
        const dx = leafRand() * 512; const dy = leafRand() * 512;
        const dw = 6 + leafRand() * 16; const dh = 3 + leafRand() * 6;
        const rot = leafRand() * Math.PI;
        const gv = 90 + Math.floor(leafRand() * 115);
        lctx.fillStyle = `rgb(${gv},${gv},${gv})`;
        lctx.globalAlpha = 0.25 + leafRand() * 0.3;
        for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
          lctx.save();
          lctx.translate(dx + ox, dy + oy);
          lctx.rotate(rot);
          lctx.beginPath(); lctx.ellipse(0, 0, dw, dh, 0, 0, Math.PI * 2); lctx.fill();
          lctx.restore();
        }
      }
      lctx.globalAlpha = 1;
      const leafBump = new THREE.CanvasTexture(leafCanvas);
      leafBump.wrapS = leafBump.wrapT = THREE.RepeatWrapping;
      leafBump.repeat.set(3, 2); leafBump.anisotropy = maxAniso;
      // Milestone 25: vertexColors multiplies the crown gradient above.
      const canopyMat = new THREE.MeshStandardMaterial({ roughness: 1.0, bumpMap: leafBump, bumpScale: 0.9, envMapIntensity: 0.42, vertexColors: true });
      const canopyMeshes = [
        new THREE.InstancedMesh(mkCanopyGeo(0, this.isMobile ? 1 : 2, 0.82), canopyMat, treePts.length * 12),
        new THREE.InstancedMesh(mkCanopyGeo(37.7, 1, 0.74), canopyMat, treePts.length * 12),
        new THREE.InstancedMesh(mkCanopyGeo(91.3, 1, 0.9), canopyMat, treePts.length * 12),
        new THREE.InstancedMesh(mkCanopyGeo(55.2, 1, 0.68), canopyMat, treePts.length * 12),
        new THREE.InstancedMesh(mkCanopyGeo(123.9, 1, 0.84), canopyMat, treePts.length * 12),
      ];
      const canopyCounts = [0, 0, 0, 0, 0];
      treePts.forEach(([tx, tz, ts], ti) => {
        const inSheet = Math.abs(tx) < 15 && tz < 48 && tz > -112;
        const groundAt = (x: number, z: number) => (inSheet ? this.surfaceHeight(x, z, 1) : this.terrainHeight(x, z));
        // Milestone 24: ground the trunk by its lowest base point (sampled
        // at maximum girth) — slope estimates miss the pleat curvature
        // under sheet trees, which floated up to 0.26 m downhill.
        const baseR = 0.32 * ts * 1.5;
        let gMin = groundAt(tx, tz);
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          gMin = Math.min(gMin, groundAt(tx + Math.cos(ang) * baseR, tz + Math.sin(ang) * baseR));
        }
        const ty = gMin - 0.03;
        const cm = ti < 16 ? 0 : 1 + (ti % 4);
        const thick = 0.8 + rand() * 0.7; const hVar = 0.85 + rand() * 0.45;
        dummy.position.set(tx, ty, tz);
        dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI, (rand() - 0.5) * 0.1);
        dummy.scale.set(ts * thick, ts * hVar, ts * thick); dummy.updateMatrix();
        const tm = ti % 3;
        const trunkIndex = trunkCounts[tm];
        trunkMeshes[tm].setMatrixAt(trunkIndex, dummy.matrix);
        cGreen.setHSL(0.08 + rand() * 0.02, 0.24 + rand() * 0.1, 0.27 + rand() * 0.11);
        trunkMeshes[tm].setColorAt(trunkIndex, cGreen);
        trunkCounts[tm]++;
        if (isInPhotographedZone(tx, tz)) this.pvMarkZone('trees', trunkMeshes[tm], trunkIndex);
        // branch origins follow the bent trunk top (instance Y-rotation applied)
        const tBend = TRUNK_BENDS[tm];
        const trunkRY = dummy.rotation.y;
        const bOffX = (tBend[0] * Math.cos(trunkRY) + tBend[1] * Math.sin(trunkRY)) * ts * thick;
        const bOffZ = (-tBend[0] * Math.sin(trunkRY) + tBend[1] * Math.cos(trunkRY)) * ts * thick;
        const topY = ty + 3.3 * ts * hVar;
        const nb = 2 + Math.floor(rand() * 3);
        for (let b = 0; b < nb; b++) {
          const az = (b / nb) * Math.PI * 2 + rand() * 1.2;
          const tilt = 0.55 + rand() * 0.45;
          const dir = new THREE.Vector3(Math.cos(az) * Math.sin(tilt), Math.cos(tilt), Math.sin(az) * Math.sin(tilt)).normalize();
          const blen = (1.7 + rand() * 0.9) * ts;
          const start = new THREE.Vector3(tx + bOffX + (rand() - 0.5) * 0.2, topY - rand() * 0.7 * ts, tz + bOffZ + (rand() - 0.5) * 0.2);
          dummy.position.copy(start);
          dummy.quaternion.setFromUnitVectors(upV, dir);
          dummy.scale.set(thick, blen, thick); dummy.updateMatrix();
          const bm2 = rand() < 0.5 ? 0 : 1;
          const branchIndex = branchCounts[bm2]++;
          branchMeshes[bm2].setMatrixAt(branchIndex, dummy.matrix);
          if (isInPhotographedZone(tx, tz)) this.pvMarkZone('trees', branchMeshes[bm2], branchIndex);
          dummy.quaternion.identity();
          const nq = 2 + Math.floor(rand() * 2);
          for (let q = 0; q < nq; q++) {
            const along = blen * [0.45, 0.72, 1.0][q] * (0.92 + rand() * 0.16);
            dummy.position.set(
              start.x + dir.x * along + (rand() - 0.5) * 0.7 * ts,
              start.y + dir.y * along + (rand() - 0.5) * 0.4 * ts,
              start.z + dir.z * along + (rand() - 0.5) * 0.7 * ts,
            );
            dummy.rotation.set(rand() * 0.8, rand() * Math.PI, rand() * 0.8);
            const cs = ts * (0.75 + rand() * 0.75);
            dummy.scale.set(cs * (1.1 + rand() * 0.5), cs * (0.62 + rand() * 0.3), cs * (1.1 + rand() * 0.5));
            dummy.updateMatrix();
            const canopyIndex = canopyCounts[cm];
            canopyMeshes[cm].setMatrixAt(canopyIndex, dummy.matrix);
            cGreen.setHSL(0.24 + rand() * 0.06, 0.3 + rand() * 0.16, 0.27 + q * 0.05 + rand() * 0.14);
            canopyMeshes[cm].setColorAt(canopyIndex, cGreen);
            canopyCounts[cm]++;
            if (isInPhotographedZone(tx, tz)) this.pvMarkZone('trees', canopyMeshes[cm], canopyIndex);
          }
        }
      });
      trunkMeshes.forEach((m, mi) => {
        m.count = trunkCounts[mi];
        m.castShadow = true; m.frustumCulled = false;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      });
      branchMeshes.forEach((m, mi) => {
        m.count = branchCounts[mi];
        m.castShadow = true; m.frustumCulled = false;
      });
      for (const m of [...trunkMeshes, ...branchMeshes, ...canopyMeshes]) m.instanceMatrix.needsUpdate = true;
      canopyMeshes.forEach((m, mi) => {
        m.count = canopyCounts[mi];
        m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      });
      this.scene.add(...trunkMeshes, ...branchMeshes, ...canopyMeshes);

      const shrubCenters: [number, number][] = [[-22, 20], [23, 6], [-22, -24], [18, -38], [-19, -58], [22, -70], [-23, -84]];
      const shrubGeo = mergeVertices(new THREE.IcosahedronGeometry(0.55, 1));
      {
        // Milestone 25: same crown-gradient treatment as the canopy.
        const sp = shrubGeo.getAttribute('position') as THREE.BufferAttribute;
        const scol = new Float32Array(sp.count * 3);
        for (let vi = 0; vi < sp.count; vi++) {
          const ny = clamp01((sp.getY(vi) / 0.55 + 1) / 2);
          const sh = 0.58 + 0.47 * ny;
          scol[vi * 3] = sh; scol[vi * 3 + 1] = sh; scol[vi * 3 + 2] = sh;
        }
        shrubGeo.setAttribute('color', new THREE.BufferAttribute(scol, 3));
      }
      const shrubs = new THREE.InstancedMesh(
        shrubGeo,
        new THREE.MeshStandardMaterial({ roughness: 1.0, bumpMap: leafBump, bumpScale: 0.7, envMapIntensity: 0.25, vertexColors: true }),
        shrubCenters.length * 8,
      );
      let si = 0;
      for (const [sx0, sz0] of shrubCenters) {
        for (let i = 0; i < 8; i++) {
          const sx = sx0 + (rand() - 0.5) * 7; const sz = sz0 + (rand() - 0.5) * 7;
          const inSheet = Math.abs(sx) < 15 && sz < 48 && sz > -112;
          const sScaleY = 0.45 + rand() * 0.5;
          const sy = (inSheet ? this.surfaceHeight(sx, sz, 1) : this.terrainHeight(sx, sz)) + 0.55 * sScaleY * 0.72 - 0.05;
          dummy.position.set(sx, sy, sz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(0.8 + rand() * 1.3, sScaleY, 0.8 + rand() * 1.3);
          dummy.updateMatrix();
          shrubs.setMatrixAt(si, dummy.matrix);
          cGreen.setHSL(0.26 + rand() * 0.05, 0.32 + rand() * 0.14, 0.24 + rand() * 0.13);
          shrubs.setColorAt(si, cGreen);
          if (isInPhotographedZone(sx, sz)) this.pvMarkZone('shrubs', shrubs, si);
          si++;
        }
      }
      shrubs.instanceMatrix.needsUpdate = true;
      if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
      shrubs.receiveShadow = true;
      shrubs.frustumCulled = false;
      this.scene.add(shrubs);

      // Milestone 23: three genuinely different tuft habits — the original
      // 5-blade star, a flat 3-blade fan, and a dense 7-blade tuft — so the
      // sward reads as growth, not one stencil repeated 2,200 times.
      const mkTuft = (blades: { dx: number; dz: number; gw: number; gh: number; lean: number }[]) => {
        const gp: number[] = []; const gc: number[] = [];
        for (const bl of blades) {
          const px = -bl.dz; const pz = bl.dx;
          gp.push(px * bl.gw, 0, pz * bl.gw, -px * bl.gw, 0, -pz * bl.gw, bl.dx * bl.lean, bl.gh, bl.dz * bl.lean);
          // Milestone 25: dark base → lit tip so blades ground into the
          // soil instead of reading as uniform spikes.
          gc.push(0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 1.12, 1.12, 1.12);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
        g.computeVertexNormals();
        return g;
      };
      const tuftGeos = [
        mkTuft(Array.from({ length: 5 }, (_, b) => {
          const ang = (b / 5) * Math.PI * 2 + b * 0.7;
          return { dx: Math.cos(ang), dz: Math.sin(ang), gw: 0.075, gh: 0.3 + (b % 3) * 0.05, lean: 0.2 + (b % 2) * 0.09 };
        })),
        mkTuft([
          { dx: Math.cos(-0.62), dz: Math.sin(-0.62), gw: 0.08, gh: 0.32, lean: 0.26 },
          { dx: 1, dz: 0, gw: 0.085, gh: 0.4, lean: 0.12 },
          { dx: Math.cos(0.58), dz: Math.sin(0.58), gw: 0.08, gh: 0.35, lean: 0.24 },
        ]),
        mkTuft([
          { dx: 0, dz: -1, gw: 0.055, gh: 0.46, lean: 0.05 },
          ...Array.from({ length: 6 }, (_, b) => {
            const ang = (b / 6) * Math.PI * 2 + 0.4;
            return { dx: Math.cos(ang), dz: Math.sin(ang), gw: 0.055, gh: 0.26 + (b % 3) * 0.04, lean: 0.2 + (b % 2) * 0.05 };
          }),
        ]),
      ];
      const grassMat = new THREE.MeshStandardMaterial({ roughness: 1.0, flatShading: true, envMapIntensity: 0.2, vertexColors: true, side: THREE.DoubleSide });
      grassMat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = this.windUniform;
        shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.x += sin(uWindTime * 1.4 + instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.27) * 0.045 * smoothstep(0.0, 0.55, transformed.y);',
        );
      };
      const grassMax = this.isMobile ? 900 : 2200;
      const grassMeshes = tuftGeos.map((g) => new THREE.InstancedMesh(g, grassMat, grassMax));
      const grassCounts = [0, 0, 0];
      let placed = 0; let attempts = 0;
      while (placed < grassMax && attempts < grassMax * 6) {
        attempts++;
        let gx = -48 + rand() * 96; let gz = -85 + rand() * 145;
        if (placed % 3 === 0) {
          const tp2 = treePts[Math.floor(rand() * treePts.length)];
          gx = tp2[0] + (rand() - 0.5) * 9; gz = tp2[1] + (rand() - 0.5) * 9;
        }
        const axg = Math.abs(gx);
        if (axg < 14.5 && gz > -112 && gz < 48) continue;
        if (axg < 19 && gz > -112 && gz < 48 && rand() < ((19 - axg) / 4.5) * 0.85) continue; // soft edge — no mown line
        if (axg < 11 && gz > -16) continue;
        const patch = this.vnoise(gx * 0.06 + 4.4, gz * 0.06 - 1.9);
        if (patch < -0.25 && rand() < 0.7) continue;
        dummy.position.set(gx, this.terrainHeight(gx, gz) - 0.06, gz);
        dummy.rotation.set(0, rand() * Math.PI, (rand() - 0.5) * 0.25);
        dummy.scale.set(0.75 + rand() * 1.0, 0.7 + rand() * 0.8, 0.75 + rand() * 1.0);
        dummy.updateMatrix();
        const gm2 = Math.floor(rand() * 3);
        const grassIndex = grassCounts[gm2];
        grassMeshes[gm2].setMatrixAt(grassIndex, dummy.matrix);
        cGreen.setHSL(0.24 + rand() * 0.06, 0.38, 0.3 + rand() * 0.16);
        grassMeshes[gm2].setColorAt(grassIndex, cGreen);
        grassCounts[gm2]++;
        if (isInPhotographedZone(gx, gz)) this.pvMarkZone('grass', grassMeshes[gm2], grassIndex);
        placed++;
      }
      grassMeshes.forEach((m, mi) => {
        m.count = grassCounts[mi];
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
      });
      this.scene.add(...grassMeshes);
    }

    // ---- Milestone 22: scattered rock outcrops — geological anchors
    // tying vegetation and terraces to the land. Two displaced variants,
    // mostly pebbles with occasional boulders, slope-screened, half-buried,
    // grey-brown per-instance tint. Own seeded stream (deterministic).
    {
      const mkRockGeo = (seed: number) => {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const rp = g.getAttribute('position') as THREE.BufferAttribute;
        const rv = new THREE.Vector3();
        for (let vi = 0; vi < rp.count; vi++) {
          rv.set(rp.getX(vi), rp.getY(vi), rp.getZ(vi)).normalize();
          const sr = Math.sin(rv.x * 12.9898 + rv.y * 78.233 + rv.z * 37.719 + seed) * 43758.5453;
          const rr = 0.82 + (sr - Math.floor(sr)) * 0.38;
          rp.setXYZ(vi, rv.x * rr, rv.y * rr * 0.68, rv.z * rr);
        }
        g.computeVertexNormals();
        return g;
      };
      const rockBump = under.bump.clone(); rockBump.repeat.set(3, 3); rockBump.needsUpdate = true;
      const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.98, metalness: 0.0, bumpMap: rockBump, bumpScale: 0.1, envMapIntensity: 0.3, flatShading: true });
      const rockMeshes = [
        new THREE.InstancedMesh(mkRockGeo(11.3), rockMat, 260),
        new THREE.InstancedMesh(mkRockGeo(47.9), rockMat, 260),
      ];
      const rockCounts = [0, 0];
      const rockRand = mulberry32(20240);
      const rDummy = new THREE.Object3D();
      const cRock = new THREE.Color();
      const rockMax = this.isMobile ? 70 : 140;
      let rAttempts = 0;
      let placedMains = 0;
      while (placedMains < rockMax && rAttempts < rockMax * 10) {
        rAttempts++;
        let rx = -95 + rockRand() * 190;
        let rz = -175 + rockRand() * 245;
        if (rAttempts % 3 === 0) { // cluster along the terrace lines
          const side = rockRand() < 0.5 ? -24.3 : 24.3;
          rx = side + (rockRand() - 0.5) * 10;
          rz = -60 + rockRand() * 120;
        }
        if (Math.abs(rx) < 16.5 && rz > -112 && rz < 48) continue; // never on the sheet
        const rise = Math.abs(this.terrainHeight(rx + 1.2, rz) - this.terrainHeight(rx - 1.2, rz))
          + Math.abs(this.terrainHeight(rx, rz + 1.2) - this.terrainHeight(rx, rz - 1.2));
        if (rise > 3.2) continue;
        const sc = 0.35 + Math.pow(rockRand(), 2.2) * 1.9; // mostly pebbles, occasional boulder
        const rm = rockRand() < 0.5 ? 0 : 1;
        rDummy.position.set(rx, this.terrainHeight(rx, rz) + sc * 0.3, rz);
        rDummy.rotation.set(rockRand() * 0.6, rockRand() * Math.PI * 2, rockRand() * 0.6);
        rDummy.scale.set(sc * (0.8 + rockRand() * 0.6), sc * (0.6 + rockRand() * 0.5), sc * (0.8 + rockRand() * 0.6));
        rDummy.updateMatrix();
        const rockIndex = rockCounts[rm];
        rockMeshes[rm].setMatrixAt(rockIndex, rDummy.matrix);
        cRock.setHSL(0.09 + rockRand() * 0.03, 0.08 + rockRand() * 0.1, 0.3 + rockRand() * 0.18);
        rockMeshes[rm].setColorAt(rockIndex, cRock);
        rockCounts[rm]++;
        if (isInPhotographedZone(rx, rz)) this.pvMarkZone('rocks', rockMeshes[rm], rockIndex);
        placedMains++;
        // Milestone 23: outcrop satellites — clustered shards around a main
        // stone read as one geological formation, not scattered pebbles.
        if (rockRand() < 0.45) {
          const nSat = 2 + Math.floor(rockRand() * 3);
          for (let sIdx = 0; sIdx < nSat; sIdx++) {
            const sx2 = rx + (rockRand() - 0.5) * 2.4 * sc;
            const sz2 = rz + (rockRand() - 0.5) * 2.4 * sc;
            if (Math.abs(sx2) < 16.5 && sz2 > -112 && sz2 < 48) continue;
            const ssc = sc * (0.35 + rockRand() * 0.3);
            const srm = rockRand() < 0.5 ? 0 : 1;
            if (rockCounts[srm] >= 260) continue;
            rDummy.position.set(sx2, this.terrainHeight(sx2, sz2) + ssc * 0.3, sz2);
            rDummy.rotation.set(rockRand() * 0.6, rockRand() * Math.PI * 2, rockRand() * 0.6);
            rDummy.scale.set(ssc * (0.8 + rockRand() * 0.6), ssc * (0.6 + rockRand() * 0.5), ssc * (0.8 + rockRand() * 0.6));
            rDummy.updateMatrix();
            const satIndex = rockCounts[srm];
            rockMeshes[srm].setMatrixAt(satIndex, rDummy.matrix);
            cRock.setHSL(0.09 + rockRand() * 0.03, 0.08 + rockRand() * 0.1, 0.3 + rockRand() * 0.18);
            rockMeshes[srm].setColorAt(satIndex, cRock);
            rockCounts[srm]++;
            if (isInPhotographedZone(sx2, sz2)) this.pvMarkZone('rocks', rockMeshes[srm], satIndex);
          }
        }
      }
      rockMeshes.forEach((m, mi) => {
        m.count = rockCounts[mi];
        m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      });
      this.scene.add(...rockMeshes);
    }

    // ---- Monumental folded roof pavilion (M15): folded porcelain plate
    // with real thickness (1.15 m), dark mineral underside, perimeter fascia,
    // carried by two fin walls under the high left edge and two slender
    // columns at the right — a cantilevered roof over the crossing.
    {
      const RX0 = -19; const RX1 = 15; const RZ0 = 2; const RZ1 = -30; const TH = 1.15;
      const SEGX = 64; const SEGZ = 56;
      const mkSurf = (yOff: number, flip: boolean) => {
        const pos: number[] = []; const uv: number[] = []; const idx: number[] = [];
        for (let j = 0; j <= SEGZ; j++) {
          const z = RZ0 + ((RZ1 - RZ0) * j) / SEGZ;
          for (let i = 0; i <= SEGX; i++) {
            const x = RX0 + ((RX1 - RX0) * i) / SEGX;
            pos.push(x, this.roofHeight(x, z) + yOff, z);
            uv.push((x - RX0) * 0.15, -z * 0.15);
          }
        }
        const W = SEGX + 1;
        for (let j = 0; j < SEGZ; j++) for (let i = 0; i < SEGX; i++) {
          const a = j * W + i; const b = a + 1; const c = a + W; const d = c + 1;
          if (!flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx); g.computeVertexNormals();
        return g;
      };
      const roofTop = new THREE.Mesh(mkSurf(0, false), roofTopMat);
      roofTop.castShadow = true; roofTop.receiveShadow = true;
      this.scene.add(roofTop);
      const roofUnder = new THREE.Mesh(mkSurf(-TH, true), roofUnderMat);
      roofUnder.receiveShadow = true;
      this.scene.add(roofUnder);
      // perimeter fascia: the visible 1.15 m edge thickness all round
      const fPos: number[] = []; const fUv: number[] = []; const fIdx: number[] = [];
      const loopPts: [number, number][] = [];
      for (let i = 0; i <= SEGX; i++) loopPts.push([RX0 + ((RX1 - RX0) * i) / SEGX, RZ0]);
      for (let j = 1; j <= SEGZ; j++) loopPts.push([RX1, RZ0 + ((RZ1 - RZ0) * j) / SEGZ]);
      for (let i = SEGX - 1; i >= 0; i--) loopPts.push([RX0 + ((RX1 - RX0) * i) / SEGX, RZ1]);
      for (let j = SEGZ - 1; j >= 1; j--) loopPts.push([RX0, RZ0 + ((RZ1 - RZ0) * j) / SEGZ]);
      for (const [lx, lz] of loopPts) {
        const ty = this.roofHeight(lx, lz);
        fPos.push(lx, ty, lz, lx, ty - TH, lz);
        fUv.push(lx * 0.15, -lz * 0.15, lx * 0.15, -lz * 0.15 + TH * 0.15);
      }
      for (let k = 0; k < loopPts.length; k++) {
        const k2 = (k + 1) % loopPts.length;
        const a = k * 2; const b = a + 1; const c = k2 * 2; const d = c + 1;
        fIdx.push(a, b, c, c, b, d);
      }
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      fGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
      fGeo.setIndex(fIdx); fGeo.computeVertexNormals();
      const fasciaTex = porc.map.clone(); fasciaTex.needsUpdate = true;
      const fasciaBump = porc.bump.clone(); fasciaBump.needsUpdate = true;
      const fasciaRough = porc.rough.clone(); fasciaRough.needsUpdate = true;
      const fascia = new THREE.Mesh(fGeo, new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ddd6c8'), map: fasciaTex, bumpMap: fasciaBump, bumpScale: 0.08,
        roughnessMap: fasciaRough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.5, side: THREE.DoubleSide,
      }));
      fascia.castShadow = true; fascia.receiveShadow = true;
      this.scene.add(fascia);
      // edge beams tucked under the front/back fascia — stiffened slab edges
      for (const bz of [RZ0 - 0.35, RZ1 + 0.35]) {
        const bPos: number[] = []; const bUv: number[] = []; const bIdx: number[] = [];
        const bSeg = 28;
        for (let i = 0; i <= bSeg; i++) {
          const bx = RX0 + 0.8 + ((RX1 - 0.8 - (RX0 + 0.8)) * i) / bSeg;
          const topB = this.roofHeight(bx, bz) - TH + 0.2;
          const botB = topB - 0.85;
          bPos.push(bx, topB, bz + 0.28, bx, botB, bz + 0.28, bx, botB, bz - 0.28, bx, topB, bz - 0.28);
          bUv.push(bx * 0.15, 0, bx * 0.15, 0.4, bx * 0.15, 0.7, bx * 0.15, 1.0);
        }
        for (let i = 0; i < bSeg; i++) {
          const a = i * 4; const b = a + 4;
          bIdx.push(a, b, a + 1, b, b + 1, a + 1);
          bIdx.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
          bIdx.push(a + 2, b + 2, a + 3, b + 2, b + 3, a + 3);
        }
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
        bGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2));
        bGeo.setIndex(bIdx); bGeo.computeVertexNormals();
        const beam = new THREE.Mesh(bGeo, stoneMat);
        beam.castShadow = true; beam.receiveShadow = true;
        this.scene.add(beam);
      }

      // supports: fin walls under the high left edge, slender columns right
      for (const fz of [-6, -22]) {
        const fx = -16.5; const fh2 = 0.45;
        const fz0 = fz - 2.25; const fz1 = fz + 2.25; const fseg = 4;
        const fp2: number[] = []; const fuv2: number[] = []; const fidx: number[] = [];
        for (let k = 0; k <= fseg; k++) {
          const z = fz0 + ((fz1 - fz0) * k) / fseg;
          const top = this.roofHeight(fx, z) - TH + 0.25;
          fp2.push(fx + fh2, -0.7, z, fx + fh2, top, z, fx - fh2, top, z, fx - fh2, -0.7, z);
          fuv2.push(z * 0.15, -0.105, z * 0.15, top * 0.15, z * 0.15, top * 0.15, z * 0.15, -0.105);
        }
        for (let k = 0; k < fseg; k++) {
          const a = k * 4; const b = a + 4;
          fidx.push(a, b, a + 1, b, b + 1, a + 1);
          fidx.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
          fidx.push(a + 2, b + 2, a + 3, b + 2, b + 3, a + 3);
        }
        const fgeo = new THREE.BufferGeometry();
        fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fp2, 3));
        fgeo.setAttribute('uv', new THREE.Float32BufferAttribute(fuv2, 2));
        fgeo.setIndex(fidx); fgeo.computeVertexNormals();
        const fin = new THREE.Mesh(fgeo, stoneMat);
        fin.castShadow = true; fin.receiveShadow = true;
        this.scene.add(fin);
        const fpl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.25, 5.2), stoneMat);
        fpl.position.set(fx, -0.58, fz);
        fpl.castShadow = true; fpl.receiveShadow = true;
        this.scene.add(fpl);
      }
      const colBump = stoneBump.clone(); colBump.repeat.set(2, 6); colBump.needsUpdate = true;
      const colMat = stoneMat.clone(); colMat.bumpMap = colBump; colMat.needsUpdate = true;
      for (const [cx2, cz2] of [[13.5, 0], [13.5, -14], [13.5, -27]] as [number, number][]) {
        const topY = this.roofHeight(cx2, cz2) - TH;
        const ch = topY + 0.2 + 0.7; // top embedded 0.2 into the slab
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, ch, 0.8), colMat);
        col.position.set(cx2, -0.7 + ch / 2, cz2);
        col.castShadow = true; col.receiveShadow = true;
        this.scene.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 1.15), stoneMat);
        cap.position.set(cx2, topY + 0.02, cz2);
        cap.castShadow = true; cap.receiveShadow = true;
        this.scene.add(cap);
        // Milestone 24: footing pad sized to the slope beneath it — the
        // valley-edge column's sheet falls 1.7 m across the old flat plinth,
        // which floated up to 0.67 m clear of the ground downhill.
        let padMin = Infinity; let padMax = -Infinity;
        for (const [ox, oz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7], [0, 0]] as [number, number][]) {
          const ph = this.surfaceHeight(cx2 + ox, cz2 + oz, 1);
          padMin = Math.min(padMin, ph); padMax = Math.max(padMax, ph);
        }
        const padH = 0.3 + (padMax - padMin);
        const cpl = new THREE.Mesh(new THREE.BoxGeometry(1.4, padH, 1.4), stoneMat);
        cpl.position.set(cx2, padMin + padH / 2 - 0.04, cz2);
        cpl.castShadow = true; cpl.receiveShadow = true;
        this.scene.add(cpl);
        const btrim = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 1.05), colMat);
        btrim.position.set(cx2, padMin + padH + 0.05, cz2);
        btrim.castShadow = true; btrim.receiveShadow = true;
        this.scene.add(btrim);
      }

      // Milestone 21: soft contact shadows ground the supports in the
      // surface — columns on the sheet, fin plinths on the land.
      const decalMat = new THREE.MeshBasicMaterial({
        map: dotTexture(), color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const decal = (w: number, d: number, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), decalMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, y, z);
        m.renderOrder = 1;
        this.scene.add(m);
      };
      for (const [dcx, dcz] of [[13.5, 0], [13.5, -14], [13.5, -27]] as [number, number][]) {
        let dMin = Infinity;
        for (const [ox, oz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7], [0, 0]] as [number, number][]) {
          dMin = Math.min(dMin, this.surfaceHeight(dcx + ox, dcz + oz, 1));
        }
        decal(2.7, 2.7, dcx, dMin + 0.04, dcz);
      }
      for (const dfz of [-6, -22]) {
        decal(2.7, 6.6, -16.5, this.terrainHeight(-16.5, dfz) + 0.04, dfz);
      }
    }

    this.loadPhotoMaterials(topMat, underMat, this.apronMat, roofTopMat, roofUnderMat);

    // garment moments — anchored in valleys / on creases of the surface
    const defs: [number, number][] = [
      [-3.6, -32], // Eclipse Tee — valley one, lying on the left slope
      [-3.4, -48], // Pivot Compression Tee — inside the pleats (The Movement)
      [3.6, -62], // Raw Selvedge — on valley two's crease
      [3.2, -84], // Aura Signet Ring — valley three recess (The Details)
      [-2.8, -86], // Cuban Chain — valley three, small and precise
    ];
    for (const [x, z] of defs) {
      const y = this.surfaceHeight(x, z);
      this.alcoves.push({
        anchor: new THREE.Vector3(x, y + 0.15, z),
        normal: this.surfaceNormal(x, z),
      });
    }

    // contact shadows grounding each garment pocket in the surface
    this.contactMat = new THREE.MeshBasicMaterial({
      map: dotTexture(),
      color: new THREE.Color('#000000'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const contactScales = [1, 1, 1, 0.7, 0.85];
    this.alcoves.forEach((a, idx) => {
      const n = a.normal;
      const xAxis = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize();
      const yAxis = new THREE.Vector3().crossVectors(n, xAxis).normalize();
      const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, n);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), this.contactMat!);
      m.quaternion.setFromRotationMatrix(basis);
      const p = a.anchor.clone();
      p.y -= 0.15;
      p.addScaledVector(n, 0.06);
      m.position.copy(p);
      const sc = contactScales[idx] ?? 1;
      m.scale.set(sc, sc, 1);
      m.renderOrder = 2;
      this.contactShadows.push(m);
      this.scene.add(m);
    });

    // architectural recess for the Discovery garment: a dark mineral liner
    // draped onto the slope at the anchor, so the photograph rises out of
    // the architecture instead of floating in front of it
    this.recessMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2b2926'),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const rec = this.alcoves[0];
    if (rec) {
      // Milestone 14 prototype niche: a true architectural bay built against
      // the valley slope — back panel, side/head returns with real depth, a
      // projecting sill and a plinth landing on the ground. The M12 DOM
      // print aligns to the bay mouth; its editorial label is unchanged.
      const bayZ = new THREE.Vector3(0.5, 0.02, 1).normalize();
      const bayX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), bayZ).normalize();
      const bayY = new THREE.Vector3().crossVectors(bayZ, bayX).normalize();
      const bay = new THREE.Group();
      bay.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bayX, bayY, bayZ));
      const BW = 3.4; const BH = 2.55; const BD = 0.62;
      bay.position.copy(rec.anchor).addScaledVector(bayZ, 0.28);
      bay.position.y += BH / 2 - 0.38;
      const surround = new THREE.Mesh(new THREE.PlaneGeometry(BW + 0.6, BH + 0.6), this.recessMat);
      bay.add(surround);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), this.recessMat);
      back.position.z = 0.06;
      bay.add(back);
      for (const sx of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.2, BH + 0.42, BD), this.recessMat);
        jamb.position.set(sx * (BW / 2 + 0.1), 0, BD / 2);
        bay.add(jamb);
      }
      const head = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.6, 0.2, BD), this.recessMat);
      head.position.set(0, BH / 2 + 0.11, BD / 2);
      bay.add(head);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.78, 0.24, BD + 0.2), stoneMat);
      sill.position.set(0, -(BH / 2 + 0.12), BD / 2);
      bay.add(sill);
      const nichePlinth = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.5, 1.5, BD + 0.1), stoneMat);
      nichePlinth.position.set(0, -(BH / 2 + 0.24 + 0.75), BD / 2 - 0.04);
      bay.add(nichePlinth);
      bay.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
      });
      this.scene.add(bay);
      // project the DOM print at the bay mouth, aligned with the niche
      rec.anchor.copy(bay.position).addScaledVector(bayZ, BD + 0.14);
    }
  }

  // ------------------------------------------------------------ M30: The Photographed Valley
  // One representative section (pavilion crossing + first garment valley)
  // swaps its procedural vegetation/rocks for genuine CC0 scanned assets.
  // Procedural instances inside the zone are recorded during buildFold and
  // zero-scaled only after the matching scanned asset has loaded, so a
  // failed fetch leaves the approved procedural world intact.

  private get pvMaxAnisotropy() {
    return Math.min(this.isMobile ? 8 : 16, this.renderer.capabilities.getMaxAnisotropy() || 8);
  }

  private pvMarkZone(system: string, mesh: THREE.InstancedMesh, index: number) {
    const list = this.pvZoneInstances.get(system) ?? [];
    list.push({ mesh, index });
    this.pvZoneInstances.set(system, list);
  }

  private pvSuppressZone(system: string) {
    const entries = this.pvZoneInstances.get(system);
    if (!entries) return;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { mesh, index } of entries) {
      mesh.setMatrixAt(index, zero);
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.pvZoneInstances.delete(system);
  }

  private loadPhotographedEnvironment() {
    const loader = new EXRLoader();
    loader
      .loadAsync(photographedHdriUrl(this.isMobile))
      .then((tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        try {
          const rt = pmrem.fromEquirectangular(tex);
          const old = this.scene.environment;
          this.scene.environment = rt.texture;
          // Measured HDRI sun pixel sits at u≈0.508; rotating the
          // environment ~49° about Y aligns its azimuth with SUN_OFFSET
          // (atan2(18,14)≈52°) so PMREM highlights agree with the shadow sun.
          this.scene.environmentRotation.set(0, THREE.MathUtils.degToRad(49), 0);
          // The EXR sun peaks above 300 (linear) where the painted canvas
          // peaked at 6 — scale the journey range down to keep porcelain
          // modelling without blown highlights.
          this.pvEnvFactor = 0.55;
          old?.dispose();
        } finally {
          pmrem.dispose();
          tex.dispose();
        }
      })
      .catch(() => undefined);
  }

  private buildPhotographedGroundPatch(maxAniso: number) {
    const { minX, maxX, minZ, maxZ } = PHOTOGRAPHED_ZONE;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const centerZ = (minZ + maxZ) / 2;
    const geo = new THREE.PlaneGeometry(width, depth, this.isMobile ? 80 : 120, this.isMobile ? 100 : 150);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 4);
    for (let vi = 0; vi < pos.count; vi++) {
      const wx = pos.getX(vi);
      const wz = pos.getZ(vi) + centerZ;
      pos.setY(vi, this.terrainHeight(wx, wz) + 0.035);
      // Feathered edge (9 m) so the photographic tile melts into the
      // procedural terrain instead of ending on a visible seam line.
      const edge = Math.min(wx - minX, maxX - wx, wz - minZ, maxZ - wz);
      const alpha = smooth(edge / 9);
      // Low-frequency tonal drift over the repeating tile: broad moisture
      // patches from the same noise the base terrain colours use.
      const n = 0.5 + 0.5 * this.vnoise(wx * 0.045 + 7.1, wz * 0.045 - 3.4);
      const n2 = 0.5 + 0.5 * this.vnoise(wx * 0.16 - 11.2, wz * 0.16 + 5.9);
      const shade = 0.84 + 0.28 * (0.65 * n + 0.35 * n2);
      colors[vi * 4] = shade * (0.98 + 0.05 * n2);
      colors[vi * 4 + 1] = shade;
      colors[vi * 4 + 2] = shade * (1.0 - 0.06 * n2);
      colors[vi * 4 + 3] = alpha;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      transparent: true,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const patch = new THREE.Mesh(geo, mat);
    patch.name = 'photographed-ground-013';
    patch.position.set(0, 0, centerZ);
    patch.receiveShadow = true;
    patch.renderOrder = 1;
    patch.visible = false; // revealed only when the photo maps arrive
    this.scene.add(patch);

    const urls = photographedGroundUrls(this.isMobile);
    const loader = new THREE.TextureLoader();
    const loadTex = (url: string, srgb: boolean) =>
      new Promise<THREE.Texture | null>((resolve) => {
        loader.load(url, (t) => {
          if (this.disposed) {
            t.dispose();
            resolve(null);
            return;
          }
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          // ~3.8 m photographic tile at every patch size (M30: 20×22 over
          // 76×84 m; M31 corridor keeps the same texel density).
          t.repeat.set(Math.max(8, Math.round(width / 3.8)), Math.max(8, Math.round(depth / 3.8)));
          t.anisotropy = maxAniso;
          if (srgb) t.colorSpace = THREE.SRGBColorSpace;
          resolve(t);
        }, undefined, () => resolve(null));
      });
    void Promise.all([
      loadTex(urls.color, true),
      loadTex(urls.normal, false),
      loadTex(urls.roughness, false),
    ]).then(([color, normal, roughness]) => {
      if (this.disposed || !color) return;
      mat.map = color;
      if (normal) mat.normalMap = normal;
      if (roughness) mat.roughnessMap = roughness;
      mat.needsUpdate = true;
      patch.visible = true;
    });
  }

  private loadPhotographedValley() {
    const load = async (kind: PhotographedModelKind) => {
      try {
        return await loadPhotographedModel(photographedModelUrl(kind, this.isMobile), this.pvMaxAnisotropy);
      } catch {
        return null;
      }
    };
    void Promise.all([load('tree'), load('tree2'), load('grass'), load('sorrel'), load('rock')]).then(
      ([tree, tree2, grass, sorrel, rock]) => {
        if (this.disposed) return;
        // Trees: suppress the procedural planting once either scanned
        // species is in place (the other species still joins if it loads).
        if (tree || tree2) {
          if (tree) this.addPhotographedTrees(tree, 1);
          if (tree2) this.addPhotographedTrees(tree2, 2);
          this.pvSuppressZone('trees');
        }
        if (grass) {
          this.addPhotographedGrass(grass);
          this.pvSuppressZone('grass');
        }
        if (sorrel) {
          this.addPhotographedSorrel(sorrel);
          this.pvSuppressZone('shrubs');
        }
        if (rock) {
          this.addPhotographedRocks(rock);
          this.pvSuppressZone('rocks');
        }
      },
    );
  }

  /**
   * M31 tree distribution for the whole corridor: the four M30 framing
   * placements kept verbatim (species 1), then seeded bands down the
   * valley alternating sides, species and a sparse far layer. Pure and
   * deterministic — grass/sorrel cluster around the same anchors, and a
   * failed species load never shifts the others. Everything stays off
   * the fold sheet (|x| ≥ 19), off steep ground, and ≥7 m from its
   * neighbours; the approach vista (z > 40) keeps |x| ≥ 26.
   */
  private pvTreeAnchors(): { x: number; z: number; rotY: number; scale: number; species: 1 | 2 }[] {
    const anchors: { x: number; z: number; rotY: number; scale: number; species: 1 | 2 }[] = [
      { x: 23, z: 10, rotY: 0.7, scale: 1.5, species: 1 },
      { x: -23, z: -14, rotY: 2.45, scale: 1.65, species: 1 },
      { x: 28, z: -33, rotY: 4.05, scale: 1.38, species: 1 },
    ];
    if (!this.isMobile) anchors.push({ x: -31, z: -39, rotY: 5.2, scale: 1.18, species: 1 });
    const rand = mulberry32(90210);
    const rise = (x: number, z: number) =>
      Math.abs(this.terrainHeight(x + 1.2, z) - this.terrainHeight(x - 1.2, z)) +
      Math.abs(this.terrainHeight(x, z + 1.2) - this.terrainHeight(x, z - 1.2));
    const clear = (x: number, z: number) => anchors.every((a) => (a.x - x) ** 2 + (a.z - z) ** 2 >= 49);
    for (let z = 50; z >= -152; z -= 9 + rand() * 5) {
      const roll = rand();
      const sides: number[] = this.isMobile
        ? roll < 0.25 ? [-1, 1] : roll < 0.65 ? [rand() < 0.5 ? -1 : 1] : []
        : roll < 0.45 ? [-1, 1] : roll < 0.85 ? [rand() < 0.5 ? -1 : 1] : [];
      for (const side of sides) {
        const far = rand() < 0.16;
        const mag = z > 40 ? 26 + rand() * rand() * 60 : far ? 66 + rand() * 44 : 19 + rand() * rand() * 46;
        const x = side * mag;
        const gz = z + (rand() - 0.5) * 6;
        if (rise(x, gz) > 3.0 || !clear(x, gz)) continue;
        const species: 1 | 2 = rand() < 0.5 ? 1 : 2;
        anchors.push({
          x,
          z: gz,
          rotY: rand() * Math.PI * 2,
          // Island Tree 01 is 5.02 m tall, Island Tree 02 3.41 m — scale
          // species 2 up ~1.47× so the two species share one canopy band.
          scale: species === 1 ? 1.15 + rand() * 0.6 : 1.7 + rand() * 0.9,
          species,
        });
      }
    }
    return anchors;
  }

  private addPhotographedTrees(model: THREE.Group, species: 1 | 2) {
    const ground = (x: number, z: number) => this.terrainHeight(x, z);
    for (const p of this.pvTreeAnchors()) {
      if (p.species !== species) continue;
      const tree = model.clone(true);
      tree.name = species === 1 ? 'island-tree-01' : 'island-tree-02';
      // World-wide planting must frustum-cull (M30's four trees did not
      // need it); geometry bounding spheres are in local space, which is
      // exactly how clones are transformed.
      tree.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.frustumCulled = true;
      });
      placeObjectOnGround(tree, { ...p, bury: 0.05 }, ground);
      this.photographedGroup.add(tree);
    }
  }

  private addPhotographedGrass(model: THREE.Group) {
    const sources = collectNamedMeshes(model, (name) => name.startsWith('grass_medium_01_'));
    if (!sources.length) return;
    const rand = mulberry32(30117);
    const anchors = this.pvTreeAnchors();
    const bySource = new Map<THREE.Mesh, { placement: InstancePlacement; tint: THREE.Color }[]>();
    const target = this.isMobile ? 120 : 240;
    let placed = 0;
    let attempts = 0;
    while (placed < target && attempts < target * 12) {
      attempts++;
      let gx: number;
      let gz: number;
      if (rand() < 0.55 && anchors.length) {
        // Clustered at tree anchors — grass grows where shade and leaf
        // litter actually collect, instead of raining evenly.
        const a = anchors[Math.floor(rand() * anchors.length)];
        gx = a.x + (rand() + rand() - 1) * 7;
        gz = a.z + (rand() + rand() - 1) * 7;
      } else {
        const side = rand() < 0.5 ? -1 : 1;
        gx = side * (17.2 + Math.pow(rand(), 1.4) * 62);
        gz = 58 - rand() * 208;
      }
      if (!isInPhotographedZone(gx, gz) || Math.abs(gx) < 17.2) continue;
      if (Math.abs(Math.abs(gx) - 24.3) < 0.7) continue; // keep off the terrace wall line
      const scale = 1.05 + rand() * 1.15;
      const source = sources[placed % sources.length];
      const list = bySource.get(source) ?? [];
      list.push({
        placement: { x: gx, y: this.terrainHeight(gx, gz) - 0.03 * scale, z: gz, rotY: rand() * Math.PI * 2, scale },
        // Per-instance tint: dry-to-lush variation so instancing never
        // reads as one stamped tuft.
        tint: new THREE.Color(0.84 + rand() * 0.2, 0.9 + rand() * 0.18, 0.76 + rand() * 0.2),
      });
      bySource.set(source, list);
      placed++;
    }
    for (const [source, entries] of bySource) {
      const inst = createInstancedFromMesh(
        source,
        entries.map((e) => e.placement),
        'grass-medium-01',
        entries.map((e) => e.tint),
      );
      if (inst) {
        inst.castShadow = false;
        this.photographedGroup.add(inst);
      }
    }
  }

  private addPhotographedSorrel(model: THREE.Group) {
    const sources = collectNamedMeshes(model, (name) => name.startsWith('shrub_sorrel_01_'));
    if (!sources.length) return;
    const rand = mulberry32(7301);
    // M30's eight hand centres kept; M31 adds seeded clusters along the
    // whole corridor so the back valleys are inhabited too.
    const centers: [number, number][] = [
      [20.5, 9], [-20.5, -10], [25, -29], [-27, -37],
      [19, 22], [-20, 27], [28, -18], [-29, 2],
    ];
    const extra = this.isMobile ? 8 : 18;
    for (let i = 0; i < extra; i++) {
      centers.push([
        (rand() < 0.5 ? -1 : 1) * (18.5 + Math.pow(rand(), 1.3) * 44),
        55 - rand() * 200,
      ]);
    }
    const bySource = new Map<THREE.Mesh, InstancePlacement[]>();
    let idx = 0;
    for (const [cx, cz] of centers) {
      const n = this.isMobile ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const gx = cx + (rand() - 0.5) * 3.4;
        const gz = cz + (rand() - 0.5) * 3.4;
        if (!isInPhotographedZone(gx, gz) || Math.abs(gx) < 17.2) continue;
        const scale = 4.5 + rand() * 4.5;
        const source = sources[idx % sources.length];
        const list = bySource.get(source) ?? [];
        list.push({ x: gx, y: this.terrainHeight(gx, gz) - 0.02 * scale, z: gz, rotY: rand() * Math.PI * 2, scale });
        bySource.set(source, list);
        idx++;
      }
    }
    for (const [source, placements] of bySource) {
      const inst = createInstancedFromMesh(source, placements, 'shrub-sorrel-01');
      if (inst) {
        inst.castShadow = false;
        this.photographedGroup.add(inst);
      }
    }
  }

  private addPhotographedRocks(model: THREE.Group) {
    const sources = collectNamedMeshes(model, (name) => name.includes('rock_moss_set_02_rock'));
    if (!sources.length) return;
    const ground = (x: number, z: number) => this.terrainHeight(x, z);
    const placements: { x: number; z: number; rotY: number; scale: number; source: number }[] = (
      this.isMobile
        ? [
            { x: 20, z: -2, rotY: 0.6, scale: 1.05, source: 0 },
            { x: -19, z: -20, rotY: 2.2, scale: 0.8, source: 2 },
            { x: 27, z: -27, rotY: 4.0, scale: 1.25, source: 3 },
            { x: -28, z: -42, rotY: 1.1, scale: 0.9, source: 5 },
          ]
        : [
            { x: 20, z: -2, rotY: 0.6, scale: 1.05, source: 0 },
            { x: -19, z: -20, rotY: 2.2, scale: 0.8, source: 2 },
            { x: 27, z: -27, rotY: 4.0, scale: 1.25, source: 3 },
            { x: -28, z: -42, rotY: 1.1, scale: 0.9, source: 5 },
            { x: 21, z: 18, rotY: 5.0, scale: 0.62, source: 1 },
            { x: -22, z: 6, rotY: 3.1, scale: 0.55, source: 6 },
          ]
    ).slice();
    // M31: seeded scatter down the whole corridor (M30 hand placements
    // above kept verbatim) — off the sheet, off steep ground, spaced out.
    const rand = mulberry32(6137);
    const extra = this.isMobile ? 9 : 18;
    let added = 0;
    let attempts = 0;
    while (added < extra && attempts < extra * 14) {
      attempts++;
      const x = (rand() < 0.5 ? -1 : 1) * (18.5 + rand() * 52);
      const z = 52 - rand() * 200;
      const rise =
        Math.abs(this.terrainHeight(x + 1.2, z) - this.terrainHeight(x - 1.2, z)) +
        Math.abs(this.terrainHeight(x, z + 1.2) - this.terrainHeight(x, z - 1.2));
      if (rise > 3.2) continue;
      if (!isInPhotographedZone(x, z)) continue;
      if (placements.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 30)) continue;
      placements.push({
        x,
        z,
        rotY: rand() * Math.PI * 2,
        scale: 0.5 + rand() * 0.9,
        source: Math.floor(rand() * sources.length),
      });
      added++;
    }
    for (const p of placements) {
      const source = sources[p.source % sources.length];
      const rock = source.clone();
      rock.name = 'rock-moss-set-02';
      rock.frustumCulled = true;
      placeObjectOnGround(rock, { x: p.x, z: p.z, rotY: p.rotY, scale: p.scale, bury: 0.06 + p.scale * 0.05 }, ground);
      this.photographedGroup.add(rock);
    }
  }

  /**
   * Swap the procedural maps for photographic CC0 plaster sets (albedo +
   * derived normal + roughness) as soon as they arrive. The procedural
   * set renders first, so nothing waits. (The PMREM environment is
   * upgraded separately by loadPhotographedEnvironment.)
   */
  private loadPhotoMaterials(topMat: THREE.MeshStandardMaterial, underMat: THREE.MeshStandardMaterial, apronMat?: THREE.MeshStandardMaterial, roofTopMat?: THREE.MeshStandardMaterial, roofUnderMat?: THREE.MeshStandardMaterial) {
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const load = (url: string, srgb: boolean, apply: (t: THREE.Texture) => void, repeat = 1) => {
      loader.load(url, (t) => {
        if (this.disposed) { t.dispose(); return; }
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repeat, repeat);
        t.anisotropy = maxAniso;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        apply(t);
      }, undefined, () => undefined);
    };
    const swap = (mat: THREE.MeshStandardMaterial, albedo: string, normal: string, rough: string, normalScale: [number, number], disposeBump: boolean, repeat = 1, tint?: string, mirrorToRecess = false) => {
      load(albedo, true, (t) => {
        const old = mat.map; mat.map = t; mat.needsUpdate = true; old?.dispose();
        if (tint) mat.color.set(tint);
        if (mirrorToRecess && this.recessMat) { this.recessMat.map = t; this.recessMat.color.set(tint ?? '#ffffff'); this.recessMat.needsUpdate = true; }
      }, repeat);
      if (normal) load(normal, false, (t) => {
        const old = mat.normalMap;
        mat.normalMap = t;
        mat.normalScale.set(normalScale[0], normalScale[1]);
        const oldBump = mat.bumpMap;
        mat.bumpMap = null;
        if (disposeBump) oldBump?.dispose();
        mat.needsUpdate = true;
        old?.dispose();
        if (mirrorToRecess && this.recessMat) { this.recessMat.normalMap = t; this.recessMat.normalScale.set(normalScale[0], normalScale[1]); this.recessMat.needsUpdate = true; }
      }, repeat);
      load(rough, false, (t) => {
        const old = mat.roughnessMap; mat.roughnessMap = t; mat.needsUpdate = true; old?.dispose();
        if (mirrorToRecess && this.recessMat) { this.recessMat.roughnessMap = t; this.recessMat.needsUpdate = true; }
      }, repeat);
    };
    const tex = (n: string) => `/textures/${n}${this.isMobile ? '-512' : ''}.jpg`;
    swap(topMat, tex('porcelain-albedo'), tex('porcelain-normal'), tex('porcelain-rough'), [0.55, 0.22], false);
    swap(underMat, tex('underside-albedo'), tex('underside-normal'), tex('underside-rough'), [0.6, 0.32], true, 1, '#a9a49a', true);
    if (apronMat) swap(apronMat, tex('porcelain-albedo'), '', tex('porcelain-rough'), [0, 0], false, 56, '#e8e2d4');
    if (roofTopMat) swap(roofTopMat, tex('porcelain-albedo'), tex('porcelain-normal'), tex('porcelain-rough'), [0.4, 0.18], false);
    if (roofUnderMat) swap(roofUnderMat, tex('underside-albedo'), tex('underside-normal'), tex('underside-rough'), [0.5, 0.25], true, 1, '#a9a49a');
    // Environment: the genuine HDRI (DayEnvironmentHDRI011) replaces the
    // painted-canvas PMREM when it arrives (loadPhotographedEnvironment);
    // the visible sky dome and fog stay the shared painted sky for brand
    // and horizon continuity.
  }

  // ------------------------------------------------------------ public API

  setPointer(nx: number, ny: number) {
    this.pointer.x = nx;
    this.pointer.y = ny;
  }

  private isSkirtBottom(li: number, vOff: number) {
    if (vOff >= 0 || !this.vLat) return false;
    const W = this.gridNX + 1;
    const i = li % W;
    const j = Math.floor(li / W);
    return i === 0 || i === this.gridNX || j === this.gridNZ;
  }

  /**
   * The formed surface: heightfield + concavity AO baked once at d=1
   * (Milestone 14 — the Fold stands completed before the visitor arrives;
   * no approach morph). Sheet normals are analytic (see apply). Skirt
   * bottoms sit on the apron plane: the sheet is grounded by real
   * foundation walls, not floating.
   */
  private setupFoldMorph(geo: THREE.BufferGeometry) {
    const NX = this.gridNX;
    const NZ = this.gridNZ;
    const W = NX + 1;
    const zF = PortalScene.Z_FRONT;
    const zB = PortalScene.Z_BACK;
    const HW = PortalScene.HALF_W;
    const makeFields = (d: number) => {
      const H = new Float32Array(W * (NZ + 1));
      const A = new Float32Array(W * (NZ + 1));
      for (let j = 0; j <= NZ; j++) {
        const z = zF + ((zB - zF) * j) / NZ;
        for (let i = 0; i <= NX; i++) {
          H[j * W + i] = this.surfaceHeight(-HW + (2 * HW * i) / NX, z, d);
        }
      }
      for (let j = 0; j <= NZ; j++) {
        for (let i = 0; i <= NX; i++) {
          const c = H[j * W + i];
          const l = H[j * W + Math.max(0, i - 1)];
          const r = H[j * W + Math.min(NX, i + 1)];
          const u = H[Math.max(0, j - 1) * W + i];
          const dn = H[Math.min(NZ, j + 1) * W + i];
          const concavity = (l + r + u + dn) * 0.25 - c;
          A[j * W + i] = Math.min(1, Math.max(0.58, 1 - concavity * 3.4));
        }
      }
      return { H, A };
    };
    const apply = (H: Float32Array, A: Float32Array) => {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      if (!this.vLat || !this.vOff) return;
      for (let v = 0; v < pos.count; v++) {
        const li = this.vLat[v];
        const bottom = this.isSkirtBottom(li, this.vOff[v]);
        pos.setY(v, bottom ? APRON_Y : H[li] + this.vOff[v]);
        const a = bottom ? A[li] * 0.55 : A[li];
        col.setXYZ(v, a, a, a);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      geo.computeVertexNormals();
      // The sheet is non-indexed, so computeVertexNormals yields flat
      // per-triangle facets — visible banding on a sculptural surface.
      // Replace sheet normals with analytic heightfield normals; skirt
      // (foundation wall) vertices keep their true face normals.
      const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
      const ex = (2 * HW) / NX;
      const ez = Math.abs(zF - zB) / NZ;
      if (this.vOff) {
        for (let v = 0; v < nor.count; v++) {
          if (this.vOff[v] !== 0) continue;
          const li = this.vLat[v];
          const i = li % W;
          const j = Math.floor(li / W);
          const dx = H[j * W + Math.min(NX, i + 1)] - H[j * W + Math.max(0, i - 1)];
          const dz = H[Math.min(NZ, j + 1) * W + i] - H[Math.max(0, j - 1) * W + i];
          let nx = -dx / (2 * ex);
          let nz = -dz / (2 * ez);
          let ny = 1;
          const inv = 1 / Math.hypot(nx, ny, nz);
          nor.setXYZ(v, nx * inv, ny * inv, nz * inv);
        }
        nor.needsUpdate = true;
      }
    };
    const f0 = makeFields(0);
    const f1 = makeFields(1);
    this.ao1 = f1.A;
    apply(f0.H, f0.A);
    apply(f1.H, f1.A);
    // Milestone 14: the Fold is built once, formed. It exists before the
    // visitor approaches and never unfolds in response to scroll — reveal
    // comes from camera movement, perspective and occlusion only.
    void f0;
    apply(f1.H, f1.A);
    this.colorPrelude = 1;
    this.prelude = 1;
  }

  private updateDeform(_p: number) {
    // static formed world: vertex AO is baked at d=1, nothing animates
    if (!this.foldGeo || !this.ao1 || !this.vLat || !this.vOff) return;
    if (this.colorPrelude === 1) return;
    const col = this.foldGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let v = 0; v < col.count; v++) {
      const li = this.vLat[v];
      let a = this.ao1[li];
      if (this.isSkirtBottom(li, this.vOff[v])) a *= 0.55;
      col.setXYZ(v, a, a, a);
    }
    col.needsUpdate = true;
    this.colorPrelude = 1;
  }

  // ------------------------------------------------------------ the one journey path
  // Milestone 19: the route is designed in plan (x, z) as a walker meets
  // the place, arc-length parameterized, then mapped from scroll by
  // distance travelled (two-stage Hermite in evalJourney). Position,
  // velocity and orientation are continuous at every key by construction
  // — there are no segment hand-offs left to jump, and reverse scrolling
  // retraces the same path exactly.
  private get preVh() { return this.isMobile ? 240 : 200; }
  private get crossVh() { return this.isMobile ? 200 : 170; }
  private readonly worldVh = 460;

  private scalarTangents(xs: number[], ys: number[], startScale = 0.9, endStop = true) {
    const n = xs.length;
    const h: number[] = [];
    const d: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      h.push(Math.max(1e-6, xs[i + 1] - xs[i]));
      d.push((ys[i + 1] - ys[i]) / h[i]);
    }
    const m = new Array<number>(n).fill(0);
    m[0] = d[0] * startScale;
    m[n - 1] = endStop ? 0 : d[n - 1];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
    return m;
  }

  // Vector tangents for the journey spline: at each key the direction is
  // the bisector of the incoming/outgoing secants — so the camera turns
  // the way the plan route turns, with no per-axis sign flips — and the
  // horizontal magnitude is the mean secant speed; the vertical
  // component is the mean secant slope. The final key rests (tangent 0)
  // so the journey settles to a stop; the first key keeps 0.9x secant.
  private vectorTangents(ts: number[], P: THREE.Vector3[]) {
    const n = P.length;
    const T: THREE.Vector3[] = new Array(n);
    const sec = (i: number) => {
      const dt = Math.max(1e-6, ts[i + 1] - ts[i]);
      return new THREE.Vector3((P[i + 1].x - P[i].x) / dt, (P[i + 1].y - P[i].y) / dt, (P[i + 1].z - P[i].z) / dt);
    };
    T[0] = sec(0).multiplyScalar(0.9);
    T[n - 1] = new THREE.Vector3();
    for (let i = 1; i < n - 1; i++) {
      const vin = sec(i - 1);
      const vout = sec(i);
      const hin = Math.hypot(vin.x, vin.z);
      const hout = Math.hypot(vout.x, vout.z);
      if (hin < 1e-9 || hout < 1e-9) {
        T[i] = new THREE.Vector3((vin.x + vout.x) / 2, (vin.y + vout.y) / 2, (vin.z + vout.z) / 2);
        continue;
      }
      const thin = Math.atan2(vin.x, -vin.z);
      const thout = Math.atan2(vout.x, -vout.z);
      let d = thout - thin;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d <= -Math.PI) d += 2 * Math.PI;
      if (Math.abs(Math.abs(d) - Math.PI) < 1e-6) {
        const cy = vin.z * vout.x - vin.x * vout.z;
        d = cy < 0 ? Math.PI : -Math.PI;
      }
      const thm = thin + d / 2;
      const sh = (hin + hout) / 2;
      T[i] = new THREE.Vector3(Math.sin(thm) * sh, (vin.y + vout.y) / 2, -Math.cos(thm) * sh);
    }
    return T;
  }

  private buildJourneyKeys() {
    const total = this.preVh + this.crossVh + this.worldVh;
    this.uPre = this.preVh / total;
    this.uCross = (this.preVh + this.crossVh) / total;
    const startZ = this.isMobile ? 44 : 40;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Eye height follows the ground the visitor walks on: every key from
    // the crossing onward sits a believable 1.75 m above the actual sheet
    // at its own (x, z), so the route rises and dips with valleys and
    // pleats instead of floating at a fixed altitude over them.
    const eyeAt = (x: number, z: number, h = 1.75) => this.surfaceHeight(x, z, 1) + h;
    // Milestone 19 — THE WORLD OF INFINITE AURA. The route is designed
    // in plan first, as a walker meets the place, then mapped to scroll
    // by distance travelled. A descending eastern arc brings the
    // pavilion in across the plain; the crossing threads the roof from
    // east-of-centre to mid-span and exits toward the first garment
    // pocket; the world route then makes the journey's one true
    // switchback — east around the Eclipse niche, west across the
    // pleat furrow past Pivot and Raw, bending back east to Raw's side
    // (the gaze rests on Raw through the turn), then along the eastern
    // shoulder and around the final bend to settle between Signet and
    // Chain straight into the terminus rise. Heading therefore varies
    // widely (-58...+46 deg) but curvature stays gentle (min radius
    // ~2.8 m) because every turn is laid out as a wide arc in plan.
    type RK = { x: number; z: number; look: [number, number, number]; y: number; seg: 'pre' | 'cross' | 'world'; frac: number };
    const raw: RK[] = [
      { x: -14, z: startZ + 16, look: [3, 4.0, -24], y: 7.5, seg: 'pre', frac: 0 },
      { x: -7, z: 40, look: [-1, 4.6, -14], y: 4.9, seg: 'pre', frac: 0.3 },
      { x: 0, z: 31, look: [-1, 5, -14], y: 3.3, seg: 'pre', frac: 0.54 },
      { x: 6, z: 23, look: [-2, 5.5, -14], y: eyeAt(6, 23, 2.4), seg: 'pre', frac: 0.71 },
      { x: 8.5, z: 17, look: [-2, 5.5, -14], y: eyeAt(8.5, 17, 2.1), seg: 'pre', frac: 0.84 },
      { x: 7.5, z: 8, look: [-2, 5, -16], y: eyeAt(7.5, 8, 1.85), seg: 'pre', frac: 1 },
      { x: 5.5, z: -3, look: [-3, 4.4, -20], y: eyeAt(5.5, -3, 1.8), seg: 'cross', frac: 0.5 },
      { x: -1, z: -13, look: [-4, 3.6, -27], y: eyeAt(-1, -13), seg: 'cross', frac: 1 },
      { x: -3.5, z: -18.5, look: [-2, 3.8, -28], y: eyeAt(-3.5, -18.5), seg: 'world', frac: 0 },
      { x: -5, z: -23, look: [-1, 3.2, -33], y: eyeAt(-5, -23), seg: 'world', frac: 0 },
      { x: -2.5, z: -27, look: [-2, 2.4, -38], y: eyeAt(-2.5, -27), seg: 'world', frac: 0 },
      { x: 1.6, z: -32.2, look: [-2, 2.2, -43], y: eyeAt(1.6, -32.2), seg: 'world', frac: 0 },
      { x: 0.9, z: -34.8, look: [-2.8, 2, -50], y: eyeAt(0.9, -34.8), seg: 'world', frac: 0 },
      { x: 0.6, z: -38.5, look: [-2.8, 2, -50], y: eyeAt(0.6, -38.5), seg: 'world', frac: 0 },
      { x: 2.2, z: -41.5, look: [-3, 2, -52], y: eyeAt(2.2, -41.5), seg: 'world', frac: 0 },
      { x: 2.2, z: -44.5, look: [-3.4, 1.9, -50], y: eyeAt(2.2, -44.5), seg: 'world', frac: 0 },
      { x: 1, z: -48.5, look: [-1.5, 2.2, -60], y: eyeAt(1, -48.5), seg: 'world', frac: 0 },
      { x: -1, z: -53, look: [-0.5, 2.2, -63], y: eyeAt(-1, -53), seg: 'world', frac: 0 },
      { x: 1.5, z: -58, look: [3.4, 1.9, -64], y: eyeAt(1.5, -58), seg: 'world', frac: 0 },
      { x: 5, z: -63, look: [2, 2.2, -74], y: eyeAt(5, -63), seg: 'world', frac: 0 },
      { x: 8.5, z: -71, look: [0, 2.5, -82], y: eyeAt(8.5, -71), seg: 'world', frac: 0 },
      { x: 7, z: -76, look: [-1, 2.2, -84], y: eyeAt(7, -76), seg: 'world', frac: 0 },
      { x: 3, z: -79, look: [-2, 2, -87], y: eyeAt(3, -79), seg: 'world', frac: 0 },
      { x: 1, z: -80.6, look: [-2.5, 2, -88], y: eyeAt(1, -80.6), seg: 'world', frac: 0 },
      { x: -0.8, z: -82.8, look: [-2, 2, -90], y: eyeAt(-0.8, -82.8), seg: 'world', frac: 0 },
      { x: -0.6, z: -85.8, look: [-1, 2, -95], y: eyeAt(-0.6, -85.8), seg: 'world', frac: 0 },
      { x: 0, z: -88, look: [-1.2, 2, -98], y: eyeAt(0, -88), seg: 'world', frac: 0 },
      { x: 0, z: -91, look: [-0.5, 2.2, -102], y: eyeAt(0, -91), seg: 'world', frac: 0 },
      { x: 0, z: -94.5, look: [-0.3, 3, -107], y: eyeAt(0, -94.5), seg: 'world', frac: 0 },
      { x: 0, z: -97, look: [0, 4, -112], y: eyeAt(0, -97), seg: 'world', frac: 0 },
    ];
    const pts = raw.map((k) => V(k.x, k.y, k.z));
    const looks = raw.map((k) => V(k.look[0], k.look[1], k.look[2]));
    const n = raw.length;
    // Two-pass arc-length parameterization: the position spline is built
    // in distance space, so curvature is a property of the plan route,
    // not of how the scroll happens to be sliced.
    const evalH = (ts: number[], PT: THREE.Vector3[], LT: THREE.Vector3[], u: number, outP: THREE.Vector3, outL: THREE.Vector3) => {
      let i = 0;
      while (i < n - 2 && u > ts[i + 1]) i++;
      const h = Math.max(1e-6, ts[i + 1] - ts[i]);
      const t = clamp01((u - ts[i]) / h);
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const pa = PT[i];
      const pb = PT[i + 1];
      const la = LT[i];
      const lb = LT[i + 1];
      outP.set(
        h00 * pts[i].x + h10 * h * pa.x + h01 * pts[i + 1].x + h11 * h * pb.x,
        h00 * pts[i].y + h10 * h * pa.y + h01 * pts[i + 1].y + h11 * h * pb.y,
        h00 * pts[i].z + h10 * h * pa.z + h01 * pts[i + 1].z + h11 * h * pb.z,
      );
      outL.set(
        h00 * looks[i].x + h10 * h * la.x + h01 * looks[i + 1].x + h11 * h * lb.x,
        h00 * looks[i].y + h10 * h * la.y + h01 * looks[i + 1].y + h11 * h * lb.y,
        h00 * looks[i].z + h10 * h * la.z + h01 * looks[i + 1].z + h11 * h * lb.z,
      );
    };
    const arcFractions = (ts: number[], PT: THREE.Vector3[], LT: THREE.Vector3[]) => {
      const N = 800;
      const tmpP = new THREE.Vector3();
      const tmpL = new THREE.Vector3();
      const cum = [0];
      const prev = pts[0].clone();
      for (let s = 1; s <= N; s++) {
        evalH(ts, PT, LT, s / N, tmpP, tmpL);
        cum.push(cum[s - 1] + tmpP.distanceTo(prev));
        prev.copy(tmpP);
      }
      const tot = cum[N];
      const fr = ts.map((t) => {
        const pos = t * N;
        const i0 = Math.min(N - 1, Math.floor(pos));
        const f = pos - i0;
        return (cum[i0] * (1 - f) + cum[i0 + 1] * f) / tot;
      });
      return { fr, tot };
    };
    const chord = [0];
    for (let i = 1; i < n; i++) chord.push(chord[i - 1] + pts[i - 1].distanceTo(pts[i]));
    const tp = chord.map((c) => c / chord[n - 1]);
    let PT = this.vectorTangents(tp, pts);
    let LT = this.vectorTangents(tp, looks);
    const pass1 = arcFractions(tp, PT, LT);
    PT = this.vectorTangents(pass1.fr, pts);
    LT = this.vectorTangents(pass1.fr, looks);
    const pass2 = arcFractions(pass1.fr, PT, LT);
    const arcFr = pass2.fr;
    const totalArc = pass2.tot;
    PT = this.vectorTangents(arcFr, pts);
    LT = this.vectorTangents(arcFr, looks);
    // Scroll anchors: prelude/crossing by segment fraction; the world by
    // a composed walking-speed plan (metres per 100 vh of scroll) — slow
    // through the roof exit and the pleat bend where garments wake,
    // brisker on the open Raw/shoulder legs, settling at the terminus.
    const WORLD_FROM = 7;
    const speedFor = (i: number) => (i <= 11 ? 17 : i <= 15 ? 16 : i <= 17 ? 21 : i <= 27 ? 20 : 16);
    const scrolls = raw.map((k) => {
      if (k.seg === 'pre') return this.uPre * k.frac;
      if (k.seg === 'cross') return this.uPre + (this.uCross - this.uPre) * k.frac;
      return 0;
    });
    const vhCum = [0];
    for (let i = WORLD_FROM; i < n - 1; i++) {
      vhCum.push(vhCum[i - WORLD_FROM] + (((arcFr[i + 1] - arcFr[i]) * totalArc) / speedFor(i)) * 100);
    }
    const vhScale = this.worldVh / vhCum[vhCum.length - 1];
    for (let k = 0; k < vhCum.length; k++) {
      scrolls[WORLD_FROM + k] = this.uCross + (1 - this.uCross) * ((vhCum[k] * vhScale) / this.worldVh);
    }
    scrolls[WORLD_FROM] = this.uCross;
    this.journeyKeys = pts.map((p, i) => ({ u: scrolls[i], arc: arcFr[i], pos: p, look: looks[i] }));
    this.arcPosTan = PT;
    this.arcLookTan = LT;
    this.scrollTan = this.scalarTangents(scrolls, arcFr);
    this.evalJourney(0, this.journeyPos, this.journeyLook);
  }

  private evalJourney(uRaw: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
    const keys = this.journeyKeys;
    if (!keys.length) return;
    const u = clamp01(uRaw);
    // Stage 1 — scroll fraction -> arc-length fraction: a monotone
    // scalar Hermite over the key anchors. This is where the composed
    // pacing lives.
    let i = 0;
    while (i < keys.length - 2 && u > keys[i + 1].u) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const hs = Math.max(1e-6, b.u - a.u);
    const tsc = clamp01((u - a.u) / hs);
    const ts2 = tsc * tsc;
    const ts3 = ts2 * tsc;
    const arc = clamp01(
      (2 * ts3 - 3 * ts2 + 1) * a.arc +
        (ts3 - 2 * ts2 + tsc) * hs * this.scrollTan[i] +
        (-2 * ts3 + 3 * ts2) * b.arc +
        (ts3 - ts2) * hs * this.scrollTan[i + 1],
    );
    // Stage 2 — arc-length fraction -> position/look: the plan route
    // itself, arc-length parameterized in buildJourneyKeys.
    let j = 0;
    while (j < keys.length - 2 && arc > keys[j + 1].arc) j++;
    const ka = keys[j];
    const kb = keys[j + 1];
    const h = Math.max(1e-6, kb.arc - ka.arc);
    const t = clamp01((arc - ka.arc) / h);
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    // Standard cubic Hermite end basis (t^3 - t^2): knot velocity then
    // equals the shared tangent arriving from either side, so speed and
    // orientation are continuous at every key. (Milestone 17 duplicated
    // h10 here, forcing velocity to zero at each key; measured knot
    // velocity jumps were ~360-390 units/u. Restored in M18 — see README.)
    const h11 = t3 - t2;
    const pa = this.arcPosTan[j];
    const pb = this.arcPosTan[j + 1];
    const la = this.arcLookTan[j];
    const lb = this.arcLookTan[j + 1];
    outPos.set(
      h00 * ka.pos.x + h10 * h * pa.x + h01 * kb.pos.x + h11 * h * pb.x,
      h00 * ka.pos.y + h10 * h * pa.y + h01 * kb.pos.y + h11 * h * pb.y,
      h00 * ka.pos.z + h10 * h * pa.z + h01 * kb.pos.z + h11 * h * pb.z,
    );
    outLook.set(
      h00 * ka.look.x + h10 * h * la.x + h01 * kb.look.x + h11 * h * lb.x,
      h00 * ka.look.y + h10 * h * la.y + h01 * kb.look.y + h11 * h * lb.y,
      h00 * ka.look.z + h10 * h * la.z + h01 * kb.look.z + h11 * h * lb.z,
    );
  }

  private updateJourneyLight(_u: number) {
    // Shade follows architecture, not scroll segment: how much Fold is
    // actually overhead (canopy) or towering around (valley edges/terminus)
    // at the camera's current position. Light responds to the building.
    const cp = this.journeyPos;
    const sD = -cp.z;
    // pavilion footprint x[-19,15] z[2,-30] with soft edges — shade is
    // being inside/under the actual roof, not a legacy envelope
    const roofX = smooth((cp.x + 23) / 6) * (1 - smooth((cp.x - 13) / 6));
    const roofF = (1 - smooth((cp.z - 2) / 7)) * smooth((cp.z + 36) / 8);
    const canopy = roofX * roofF * 0.85;
    const edgeMax = Math.max(this.surfaceHeight(-12, cp.z, 1), this.surfaceHeight(12, cp.z, 1));
    const valley = smooth((edgeMax - 3.2) / 5) * clamp01((sD - 20) / 12);
    const shade = Math.min(1, Math.max(canopy, valley * 0.85));
    const open = 1 - shade;
    this.scene.environmentIntensity = lerp(0.36, 0.55, open) * this.pvEnvFactor;
    // Milestone 25: the PMREM environment already supplies sky ambient;
    // hemisphere + fill stacked on top flattened all sun modelling (the
    // architectural-render look). They now only lift the shade floor.
    this.hemiLight.intensity = lerp(0.07, 0.11, open);
    this.fillLight.intensity = lerp(0.05, 0.08, open);
    this.keyLight.intensity = lerp(1.7, 2.15, open);
    // one fixed sun direction for the whole journey; the shadow frustum
    // travels with a target ahead of the visitor, the direction never does
    this.tmpTarget.copy(this.journeyPos).lerp(this.journeyLook, 0.38);
    this.tmpTarget.x = Math.max(-6, Math.min(6, this.tmpTarget.x));
    this.tmpTarget.y = Math.max(1.1, Math.min(3, this.tmpTarget.y - 0.4));
    this.keyLight.target.position.copy(this.tmpTarget);
    this.keyLight.position.copy(this.tmpTarget).add(SUN_OFFSET);
    this.keyLight.target.updateMatrixWorld();
    // Fog melts toward the sky's horizon tone — distance stays atmospheric
    // without washing cream over the hills (Milestone 22).
    this.tmpColor.copy(HORIZON_FOG).lerp(DARK_BG, shade);
    if (this.scene.fog) {
      const fog = this.scene.fog as THREE.Fog;
      fog.color.copy(this.tmpColor);
      fog.near = lerp(55, 75, open);
      fog.far = lerp(300, 360, open);
    }
    this.tmpColor.copy(PORCELAIN).lerp(DARK_BG, shade);
    (this.scene.background as THREE.Color).copy(this.tmpColor);
    if (this.skyMat) {
      const dim = 1 - shade * 0.72;
      this.skyMat.color.setRGB(dim, dim, dim);
    }
    this.renderer.toneMappingExposure = lerp(0.97, 1.0, open);
    if (this.apronMat) this.apronMat.color.lerpColors(APRON_SHADE, APRON_LIGHT, open);
  }

  /** prelude/crossing/world are the visitor's segment fractions (0..1);
   *  internally they become one continuous journey parameter. */
  setJourney(prelude = 0, crossing = 0, world = 0) {
    const p = clamp01(prelude);
    const t = clamp01(crossing);
    const w = clamp01(world);
    this.prelude = p;
    this.crossing = t;
    this.worldProgress = w;
    const total = this.preVh + this.crossVh + this.worldVh;
    this.journeyU = (p * this.preVh + t * this.crossVh + w * this.worldVh) / total;
    this.evalJourney(this.journeyU, this.journeyPos, this.journeyLook);
    this.camera.position.copy(this.journeyPos);
    this.lookTarget.copy(this.journeyLook);
    const crossSpan = Math.max(1e-4, this.uCross - this.uPre);
    this.camera.fov = (this.isMobile ? 54 : 44) + 2 * smooth((this.journeyU - this.uPre) / crossSpan);
    this.camera.updateProjectionMatrix();
    this.updateDeform(p);
    this.updateJourneyLight(this.journeyU);
  }

  setProjectCallback(fn: ((items: ProjectedItem[]) => void) | null) {
    this.projectCallback = fn;
  }

  setPrelude(p: number) { this.setJourney(p, 0, 0); }
  applyCrossing(t: number) { this.setJourney(1, t, 0); }
  setWorldProgress(p: number) { this.setJourney(1, 1, p); }

  reset() {
    this.discoveryAtt = 0;
    this.discoveryFocus = false;
    this.attInit = false;
    this.setJourney(0, 0, 0);
  }

  dispose() {
    this.disposed = true;
    this.scene.environment?.dispose();
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.projectCallback = null;
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const kill = (x: THREE.Material) => {
        const std = x as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.bumpMap?.dispose();
        std.roughnessMap?.dispose();
        x.dispose();
      };
      if (Array.isArray(m)) m.forEach(kill);
      else if (m) kill(m);
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ------------------------------------------------------------ loop

  private resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  /** Marches the camera's gaze ray against the heightfield (d=1 in-world). */
  private gazeHitPoint(out: THREE.Vector3): boolean {
    this.camera.getWorldDirection(this.tmpDir);
    const o = this.camera.position;
    let prevT = 0.5;
    for (let t = 0.5; t <= 60; t += 1) {
      const x = o.x + this.tmpDir.x * t;
      const y = o.y + this.tmpDir.y * t;
      const z = o.z + this.tmpDir.z * t;
      if (y <= this.surfaceHeight(x, z, 1) + 0.05) {
        let lo = prevT;
        let hi = t;
        for (let k = 0; k < 5; k++) {
          const mid = (lo + hi) / 2;
          const mx = o.x + this.tmpDir.x * mid;
          const my = o.y + this.tmpDir.y * mid;
          const mz = o.z + this.tmpDir.z * mid;
          if (my <= this.surfaceHeight(mx, mz, 1) + 0.05) hi = mid;
          else lo = mid;
        }
        out.set(o.x + this.tmpDir.x * hi, o.y + this.tmpDir.y * hi, o.z + this.tmpDir.z * hi);
        return true;
      }
      prevT = t;
    }
    return false;
  }

  /** Touch / keyboard / hover attention for the discovery garment. */
  setDiscoveryFocus(on: boolean) {
    this.discoveryFocus = on;
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTime) / 1000));
    this.lastTime = nowMs;
    this.windUniform.value = nowMs / 1000;

    // frame-rate independent pointer smoothing (was a fixed per-frame
    // factor, so 120Hz displays reacted twice as fast as 60Hz)
    const pf = 1 - Math.exp(-dt * 7);
    this.pointerSmooth.x += (this.pointer.x - this.pointerSmooth.x) * pf;
    this.pointerSmooth.y += (this.pointer.y - this.pointerSmooth.y) * pf;

    // camera base comes from the journey spline (set by scroll). The
    // pointer only leans during the approach, fading to exactly zero at
    // the crossing boundary — no offset hand-off, no positional jump.
    this.camera.position.copy(this.journeyPos);
    this.lookTarget.copy(this.journeyLook);
    const preWeight = this.crossing === 0 && this.worldProgress === 0 ? 1 - smooth(clamp01(this.prelude)) : 0;
    if (preWeight > 0) {
      this.camera.position.x += this.pointerSmooth.x * 0.5 * preWeight;
      this.camera.position.y += -this.pointerSmooth.y * 0.22 * preWeight;
      this.lookTarget.x += this.pointerSmooth.x * 1.5 * preWeight;
      this.lookTarget.y += this.pointerSmooth.y * 0.55 * preWeight;
    }

    this.camera.lookAt(this.lookTarget);
    // free gaze inside the world, faded in over the first 15% so orientation
    // is continuous at the chamber threshold (fine pointers only)
    const gazeW = smooth(clamp01(this.worldProgress / 0.15));
    if (this.crossing >= 1 && this.finePointer && gazeW > 0) {
      this.camera.rotateY(-this.pointerSmooth.x * 0.55 * gazeW);
      this.camera.rotateX(-this.pointerSmooth.y * 0.2 * gazeW);
    }

    // THE DISCOVERY: attention rests where the gaze lands; the first
    // garment wakes as the visitor's looking finds it — not by scroll alone
    if (this.crossing >= 1 && this.alcoves.length) {
      const anchor0 = this.alcoves[0].anchor;
      const hit = this.gazeHitPoint(this.tmpHit);
      if (hit) {
        if (!this.attInit) {
          this.attPoint.copy(this.tmpHit);
          this.attInit = true;
        } else {
          this.attPoint.lerp(this.tmpHit, 1 - Math.exp(-dt * 12));
        }
      }
      const dz0 = this.camera.position.z - anchor0.z;
      const inRange = dz0 > -2 && dz0 < 34;
      let attTarget = 0;
      if (hit && inRange) {
        attTarget = clamp01(1 - (this.attPoint.distanceTo(anchor0) - 1.4) / 3.4);
      }
      if (this.discoveryFocus && inRange) attTarget = 1;
      const attRate = attTarget > this.discoveryAtt ? 2.8 : 1.6;
      this.discoveryAtt += (attTarget - this.discoveryAtt) * (1 - Math.exp(-dt * attRate));
      // (no gaze spotlight any more — attention wakes via niche + CSS glow)
    } else {
      this.discoveryAtt *= Math.exp(-dt * 6);
    }


    if (this.contactMat) {
      this.contactMat.opacity = 0.4 * smooth(clamp01((this.crossing - 0.55) / 0.45));
    }
    this.renderer.render(this.scene, this.camera);

    if (this.projectCallback && this.crossing >= 1 && this.alcoves.length) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.updateMatrixWorld();
      const items: ProjectedItem[] = this.alcoves.map((a, idx) => {
        const v = a.anchor.clone().project(this.camera);
        const dz = this.camera.position.z - a.anchor.z;
        let opacity = clamp01((26 - dz) / 10) * clamp01((dz + 2.5) / 4.5) * (v.z < 1 ? 1 : 0);
        const dist = this.camera.position.distanceTo(a.anchor);
        const distRise = clamp01((17 - dz) / 9);
        // THE DISCOVERY garment: scroll alone only half-raises it — dim and
        // partially concealed; the visitor's attention completes the rise
        const att = idx === 0 ? this.discoveryAtt : 0;
        const rise = idx === 0 ? Math.max(Math.min(distRise, 0.45), att) : distRise;
        if (idx === 0) opacity *= 0.55 + 0.45 * att;
        // lying in the fold → standing upright as you arrive alongside it
        const layBack = (1 - rise) * 62 * Math.max(0.35, a.normal.y);
        const yaw = (1 - rise) * -a.normal.x * 26;
        return {
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          scale: Math.min(1.12, Math.max(0.45, 8.5 / Math.max(4, dist))),
          opacity,
          rise,
          tiltX: -layBack,
          tiltY: yaw,
          attention: att,
        };
      });
      this.projectCallback(items);
    }

    if (!this.readyFired) {
      this.readyFired = true;
      this.onReady?.();
    }
  };
}
