import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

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
const SUN_OFFSET = new THREE.Vector3(13, 21, 17);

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
  private creaseLight: THREE.PointLight;
  private worldLight: THREE.PointLight;
  private skyMat: THREE.MeshBasicMaterial | null = null;
  private contactMat: THREE.MeshBasicMaterial | null = null;
  private contactShadows: THREE.Mesh[] = [];
  private apronMat: THREE.MeshStandardMaterial | null = null;
  private recessMat: THREE.MeshStandardMaterial | null = null;
  private foldMesh: THREE.Mesh | null = null;
  private ao0: Float32Array | null = null;
  private ao1: Float32Array | null = null;
  private colorPrelude = -1;
  private tmpTarget = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private attentionLight: THREE.PointLight;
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
  private journeyKeys: { u: number; pos: THREE.Vector3; look: THREE.Vector3 }[] = [];
  private posTan: THREE.Vector3[] = [];
  private lookTan: THREE.Vector3[] = [];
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
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.display = 'block';

    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 54 : 44, 1, 0.1, 420);
    this.camera.position.copy(this.journeyPos);
    this.lookTarget.copy(this.journeyLook);

    this.scene.background = PORCELAIN.clone();
    this.scene.fog = new THREE.FogExp2(PORCELAIN.clone(), 0.02);

    this.hemiLight = new THREE.HemisphereLight(OFFWHITE, new THREE.Color('#8f897c'), 0.22);
    this.scene.add(this.hemiLight);

    // photographic sky environment (PMREM from a tiny custom scene) so the
    // porcelain answers grazing light like a real mineral surface
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const sc = document.createElement('canvas');
      sc.width = 32; sc.height = 256;
      const sctx = sc.getContext('2d')!;
      const gr = sctx.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#fff8ec');
      gr.addColorStop(0.45, '#eae8e1');
      gr.addColorStop(0.62, '#d9d3c3');
      gr.addColorStop(1, '#7e796a');
      sctx.fillStyle = gr;
      sctx.fillRect(0, 0, 32, 256);
      const skyTex = new THREE.CanvasTexture(sc);
      skyTex.colorSpace = THREE.SRGBColorSpace;
      envScene.add(new THREE.Mesh(
        new THREE.SphereGeometry(50, 16, 12),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide }),
      ));
      const sunCol = new THREE.Color('#ffedd0').multiplyScalar(2.2);
      const sunCard = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 16),
        new THREE.MeshBasicMaterial({ map: dotTexture(), color: sunCol, transparent: true, depthWrite: false }),
      );
      sunCard.position.set(20, 28, 12);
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

    // a warm glint that rides the crease just ahead of the camera
    this.creaseLight = new THREE.PointLight(new THREE.Color('#ffe3ba'), 0, 20, 1.7);
    this.scene.add(this.creaseLight);

    // gentle fill inside the fold's shadow so the underside stays readable
    this.worldLight = new THREE.PointLight(new THREE.Color('#d9e2ee'), 0, 40, 1.4);
    this.worldLight.position.set(0, 5, -16);
    this.scene.add(this.worldLight);

    // presence light: a warm pool resting where the visitor is looking
    // inside the world — the environment noticing them back
    this.attentionLight = new THREE.PointLight(new THREE.Color('#ffd9a8'), 0, 16, 1.7);
    this.scene.add(this.attentionLight);

    // photographic sky: gradient dome melting into the fog horizon + sun glow
    const skyC = document.createElement('canvas');
    skyC.width = 256; skyC.height = 512;
    const sg2 = skyC.getContext('2d')!;
    const sgrad = sg2.createLinearGradient(0, 0, 0, 512);
    sgrad.addColorStop(0, '#f7f2e8');
    sgrad.addColorStop(0.42, '#ece7da');
    sgrad.addColorStop(0.54, '#e4ddcd');
    sgrad.addColorStop(0.6, '#c9c0aa');
    sgrad.addColorStop(1, '#8d8676');
    sg2.fillStyle = sgrad;
    sg2.fillRect(0, 0, 256, 512);
    // faint distant stratocumulus bands — atmosphere, not decoration
    const skyRand = mulberry32(2027);
    for (let i = 0; i < 16; i++) {
      const cy = 36 + skyRand() * 280;
      const cw = 50 + skyRand() * 170;
      const ch = 5 + skyRand() * 15;
      const col: string = skyRand() > 0.45 ? '#ffffff' : '#8d8676';
      const cx0 = skyRand() * 256;
      sg2.save();
      sg2.globalAlpha = 0.03 + skyRand() * 0.045;
      sg2.fillStyle = col;
      sg2.shadowColor = col;
      sg2.shadowBlur = 22;
      for (const ox of [-256, 0, 256]) {
        sg2.beginPath();
        sg2.ellipse(cx0 + ox, cy, cw, ch, 0, 0, Math.PI * 2);
        sg2.fill();
      }
      sg2.restore();
    }
    sg2.globalAlpha = 1;
    const skyTex2 = new THREE.CanvasTexture(skyC);
    skyTex2.colorSpace = THREE.SRGBColorSpace;
    this.skyMat = new THREE.MeshBasicMaterial({ map: skyTex2, side: THREE.BackSide, fog: false, depthWrite: false });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);
    // no sun sprite: the directional light and its shadows carry the sun

    this.buildFold();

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
      2.1 * env(s, 2, 6, 18, 24) + // portal fold — the strongest crease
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

    // THE FOLD overhead (arrival portal): a canopy rising from the left,
    // its leading edge a diagonal the camera slips beneath on the right.
    // In stillness it is a low, barely perceptible swell; the approach raises it.
    const edge = -1.2 - clamp01((s - 4) / 16) * 2.2;
    const canT = smooth((edge + 2.8 - x) / 6.1);
    h += 11 * (0.16 + 0.84 * d) * canT * env(s, 3, 8.5, 16, 23);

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
    const edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6e695f'),
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.45,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, [topMat, underMat, edgeMat]);
    this.foldMesh = mesh;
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
    apron.position.y = -0.7;
    apron.receiveShadow = true;
    this.scene.add(apron);

    this.loadPhotoMaterials(topMat, underMat, this.apronMat);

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
      const rn = rec.normal;
      const rx = new THREE.Vector3(1, 0, 0).addScaledVector(rn, -rn.x).normalize();
      const ry = new THREE.Vector3().crossVectors(rn, rx).normalize();
      const rBasis = new THREE.Matrix4().makeBasis(rx, ry, rn);
      rBasis.setPosition(rec.anchor.clone().addScaledVector(rn, -0.1));
      const patch = new THREE.PlaneGeometry(3.6, 2.7, 24, 18);
      patch.applyMatrix4(rBasis);
      const pp = patch.getAttribute('position') as THREE.BufferAttribute;
      for (let vi = 0; vi < pp.count; vi++) {
        pp.setY(vi, this.surfaceHeight(pp.getX(vi), pp.getZ(vi), 1) + 0.045);
      }
      patch.computeVertexNormals();
      const recessMesh = new THREE.Mesh(patch, this.recessMat);
      recessMesh.receiveShadow = true;
      recessMesh.renderOrder = 1;
      this.scene.add(recessMesh);
    }
  }

  /**
   * Swap the procedural maps for photographic CC0 plaster sets (albedo +
   * derived normal + roughness) and a pure-sky HDRI environment, as soon
   * as they arrive. The procedural set renders first, so nothing waits.
   */
  private loadPhotoMaterials(topMat: THREE.MeshStandardMaterial, underMat: THREE.MeshStandardMaterial, apronMat?: THREE.MeshStandardMaterial) {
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
    try {
      new RGBELoader().load('/textures/sky.hdr', (hdr) => {
        if (this.disposed) { hdr.dispose(); return; }
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const rt = pmrem.fromEquirectangular(hdr);
        const prev = this.scene.environment;
        this.scene.environment = rt.texture;
        this.scene.environmentIntensity = 0.5;
        prev?.dispose();
        hdr.dispose();
        pmrem.dispose();
      }, undefined, () => undefined);
    } catch {
      // the procedural sky environment remains
    }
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
   * The approach deformation as a GPU morph between the still surface
   * (d=0) and the formed world (d=1). surfaceHeight is affine in d, so two
   * precomputed fields interpolate exactly — the per-scroll CPU rebuild of
   * ~238k vertices (the old hitch every few pixels of scroll) is gone.
   * Vertex-colour AO, which cannot morph, is refreshed at coarse quanta.
   * Skirt bottoms sit on the apron plane in both states: the sheet is
   * grounded by real foundation walls, not floating.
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
    this.ao0 = f0.A;
    this.ao1 = f1.A;
    apply(f0.H, f0.A);
    apply(f1.H, f1.A);
    const morphPos = (geo.getAttribute('position') as THREE.BufferAttribute).array.slice() as Float32Array;
    const morphNor = (geo.getAttribute('normal') as THREE.BufferAttribute).array.slice() as Float32Array;
    apply(f0.H, f0.A);
    geo.morphAttributes.position = [new THREE.Float32BufferAttribute(morphPos, 3)];
    geo.morphAttributes.normal = [new THREE.Float32BufferAttribute(morphNor, 3)];
    geo.morphTargetsRelative = false;
    this.prelude = 0.12;
  }

  private updateDeform(p: number) {
    if (this.foldMesh?.morphTargetInfluences) this.foldMesh.morphTargetInfluences[0] = p;
    if (!this.foldGeo || !this.ao0 || !this.ao1 || !this.vLat || !this.vOff) return;
    const settled = (p === 1 && this.colorPrelude === 1) || (p === 0 && this.colorPrelude === 0);
    if (settled || Math.abs(p - this.colorPrelude) <= 0.06) return;
    const col = this.foldGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let v = 0; v < col.count; v++) {
      const li = this.vLat[v];
      let a = lerp(this.ao0[li], this.ao1[li], p);
      if (this.isSkirtBottom(li, this.vOff[v])) a *= 0.55;
      col.setXYZ(v, a, a, a);
    }
    col.needsUpdate = true;
    this.colorPrelude = p;
  }

  // ------------------------------------------------------------ the one journey path
  // Camera and look-target follow a single monotone-cubic spline over the
  // whole journey (u = scroll fraction). Position, velocity and orientation
  // are continuous at every internal knot by construction — there are no
  // segment hand-offs left to jump.
  private get preVh() { return this.isMobile ? 240 : 200; }
  private get crossVh() { return this.isMobile ? 200 : 170; }
  private readonly worldVh = 420;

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

  private buildJourneyKeys() {
    const total = this.preVh + this.crossVh + this.worldVh;
    this.uPre = this.preVh / total;
    this.uCross = (this.preVh + this.crossVh) / total;
    const startZ = this.isMobile ? 44 : 40;
    const baseZ = this.isMobile ? 17.5 : 13.5;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // world easing whose initial velocity matches the crossing's exit
    // velocity (0.624 of segment average) and which settles to rest
    const worldEase = (p: number) => {
      const p2 = p * p;
      const p3 = p2 * p;
      return (2 * p3 - 3 * p2 + p) * 0.624 + (-2 * p3 + 3 * p2);
    };
    const worldPt = (p: number, x: number, y: number, lx: number, ly: number, ahead: number) => {
      const z = lerp(-8, -93, worldEase(p));
      return { u: this.uCross + p * (1 - this.uCross), pos: V(x, y, z), look: V(lx, ly, z - ahead) };
    };
    this.journeyKeys = [
      { u: 0, pos: V(0, 3.55, startZ), look: V(0, 2.35, -32) },
      { u: this.uPre * 0.45, pos: V(0, 3.12, lerp(startZ, baseZ, 0.44)), look: V(0, 2.78, -15) },
      { u: this.uPre, pos: V(0, 2.6, baseZ), look: V(0, 3.2, 0) },
      { u: (this.uPre + this.uCross) / 2, pos: V(0.12, 2.34, (baseZ - 8) / 2), look: V(0.25, 2.72, -20) },
      { u: this.uCross, pos: V(0.22, 2.12, -8), look: V(0.45, 2.3, -40) },
      worldPt(0.18, 0.05, 2.2, 0.1, 2.35, 17),
      worldPt(0.38, -0.32, 2.05, -0.55, 2.3, 18),
      worldPt(0.58, 0.28, 2.2, 0.55, 2.45, 18),
      worldPt(0.78, -0.12, 2.1, -0.2, 2.32, 17),
      worldPt(1, 0, 2.16, 0, 2.42, 17),
    ];
    const us = this.journeyKeys.map((k) => k.u);
    const tx = this.scalarTangents(us, this.journeyKeys.map((k) => k.pos.x));
    const ty = this.scalarTangents(us, this.journeyKeys.map((k) => k.pos.y));
    const tz = this.scalarTangents(us, this.journeyKeys.map((k) => k.pos.z));
    const lx = this.scalarTangents(us, this.journeyKeys.map((k) => k.look.x));
    const ly = this.scalarTangents(us, this.journeyKeys.map((k) => k.look.y));
    const lz = this.scalarTangents(us, this.journeyKeys.map((k) => k.look.z));
    this.posTan = this.journeyKeys.map((_, i) => V(tx[i], ty[i], tz[i]));
    this.lookTan = this.journeyKeys.map((_, i) => V(lx[i], ly[i], lz[i]));
    this.evalJourney(0, this.journeyPos, this.journeyLook);
  }

  private evalJourney(uRaw: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
    const keys = this.journeyKeys;
    if (!keys.length) return;
    const u = clamp01(uRaw);
    let i = 0;
    while (i < keys.length - 2 && u > keys[i + 1].u) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const h = Math.max(1e-6, b.u - a.u);
    const t = clamp01((u - a.u) / h);
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const pa = this.posTan[i], pb = this.posTan[i + 1];
    const la = this.lookTan[i], lb = this.lookTan[i + 1];
    outPos.set(
      h00 * a.pos.x + h10 * h * pa.x + h01 * b.pos.x + h11 * h * pb.x,
      h00 * a.pos.y + h10 * h * pa.y + h01 * b.pos.y + h11 * h * pb.y,
      h00 * a.pos.z + h10 * h * pa.z + h01 * b.pos.z + h11 * h * pb.z,
    );
    outLook.set(
      h00 * a.look.x + h10 * h * la.x + h01 * b.look.x + h11 * h * lb.x,
      h00 * a.look.y + h10 * h * la.y + h01 * b.look.y + h11 * h * lb.y,
      h00 * a.look.z + h10 * h * la.z + h01 * b.look.z + h11 * h * lb.z,
    );
  }

  private updateJourneyLight(u: number) {
    const crossSpan = Math.max(1e-4, this.uCross - this.uPre);
    const shade = smooth((u - this.uPre) / (crossSpan * 1.7));
    const open = 1 - shade;
    this.scene.environmentIntensity = lerp(0.16, 0.5, open);
    this.hemiLight.intensity = lerp(0.09, 0.22, open);
    this.fillLight.intensity = lerp(0.05, 0.28, open);
    this.keyLight.intensity = lerp(2.1, 2.35, open);
    this.worldLight.intensity = lerp(10, 0, open);
    // one fixed sun direction for the whole journey; the shadow frustum
    // travels with a target ahead of the visitor, the direction never does
    this.tmpTarget.copy(this.journeyPos).lerp(this.journeyLook, 0.38);
    this.tmpTarget.x = Math.max(-6, Math.min(6, this.tmpTarget.x));
    this.tmpTarget.y = Math.max(1.1, Math.min(3, this.tmpTarget.y - 0.4));
    this.keyLight.target.position.copy(this.tmpTarget);
    this.keyLight.position.copy(this.tmpTarget).add(SUN_OFFSET);
    this.keyLight.target.updateMatrixWorld();
    this.worldLight.position.copy(this.journeyLook).lerp(this.journeyPos, 0.22);
    this.worldLight.position.y += 3.4;
    this.tmpColor.copy(PORCELAIN).lerp(DARK_BG, shade);
    (this.scene.background as THREE.Color).copy(this.tmpColor);
    if (this.scene.fog) {
      const fog = this.scene.fog as THREE.FogExp2;
      fog.color.copy(this.tmpColor);
      fog.density = lerp(0.006, 0.017, open);
    }
    if (this.skyMat) {
      const dim = 1 - shade * 0.94;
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
    this.attentionLight.intensity = 0;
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
      this.camera.rotateY(-this.pointerSmooth.x * 0.38 * gazeW);
      this.camera.rotateX(-this.pointerSmooth.y * 0.14 * gazeW);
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
      this.attentionLight.position.copy(this.attPoint).addScaledVector(this.surfaceNormal(this.attPoint.x, this.attPoint.z), 0.85);
      this.attentionLight.intensity = hit ? 2.2 + this.discoveryAtt * 9 : Math.max(0, this.attentionLight.intensity - dt * 4.8);
    } else {
      this.discoveryAtt *= Math.exp(-dt * 6);
      this.attentionLight.intensity = 0;
    }

    // the crease glints: a warm light rests on the ridge ahead of the
    // camera, its strength following the journey smoothly (sin^2 bump has
    // zero velocity at both crossing boundaries)
    const sAhead = -this.camera.position.z + 12;
    const cx = this.creaseX(sAhead);
    const cz = this.camera.position.z - 12;
    this.creaseLight.position.set(cx, this.surfaceHeight(cx, cz) + 2.4, cz);
    const crossSway = this.crossing > 0 && this.crossing < 1 ? Math.sin(this.crossing * Math.PI) : 0;
    const crossBoost = crossSway * crossSway * 4.5;
    const passBoost = 5.5 * env(sAhead, 68, 74, 80, 86);
    const approachBoost = this.crossing === 0 ? clamp01(this.prelude) * 5.5 : 0;
    this.creaseLight.intensity = Math.min(9, crossBoost + passBoost + approachBoost + 1.2);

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
