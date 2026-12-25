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
const APRON_LIGHT = new THREE.Color('#ffffff');
const APRON_DARK = new THREE.Color('#111111');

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
  private creaseLight: THREE.PointLight;
  private worldLight: THREE.PointLight;
  private skyMat: THREE.MeshBasicMaterial | null = null;
  private sunSprite: THREE.Sprite | null = null;
  private contactMat: THREE.MeshBasicMaterial | null = null;
  private contactShadows: THREE.Mesh[] = [];
  private apronMat: THREE.MeshStandardMaterial | null = null;
  private sunDirV = new THREE.Vector3();
  private attentionLight: THREE.PointLight;
  private attPoint = new THREE.Vector3(0, 1, -14);
  private attInit = false;
  private discoveryAtt = 0;
  private discoveryFocus = false;
  private tmpDir = new THREE.Vector3();
  private tmpHit = new THREE.Vector3();
  private dust: THREE.Points;

  private pointer = { x: 0, y: 0 };
  private pointerSmooth = { x: 0, y: 0 };
  private crossing = 0;
  private worldProgress = 0;
  private lookTarget = new THREE.Vector3(0, 3.1, 0);
  private worldBase: THREE.Vector3 | null = null;
  private prelude = 0;
  private deformDirty = true;
  private foldGeo: THREE.BufferGeometry | null = null;
  private gridNX = 0;
  private gridNZ = 0;
  private vLat: Int32Array | null = null;
  private vOff: Float32Array | null = null;
  private heightField: Float32Array | null = null;
  private aoField: Float32Array | null = null;
  private start = performance.now();

  private static readonly HALF_W = 15;
  private static readonly Z_FRONT = 48;
  private static readonly Z_BACK = -112;

  constructor(container: HTMLElement, opts: { onReady?: () => void } = {}) {
    this.container = container;
    this.onReady = opts.onReady;
    this.isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.finePointer = window.matchMedia('(pointer: fine)').matches;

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
    this.camera.position.set(0, 2.6, this.isMobile ? 17.5 : 13.5);

    this.scene.background = PORCELAIN.clone();
    this.scene.fog = new THREE.FogExp2(PORCELAIN.clone(), 0.02);

    this.scene.add(new THREE.HemisphereLight(OFFWHITE, new THREE.Color('#8f897c'), 0.22));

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
    Object.assign(this.keyLight.shadow.camera, { left: -17, right: 17, top: 17, bottom: -10, far: 60 });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 0.035;
    this.keyLight.shadow.radius = this.isMobile ? 3 : 4;
    this.keyLight.target.position.set(0, 1, -6);
    this.scene.add(this.keyLight, this.keyLight.target);

    // cool sky fill from the opposite side — photographic modelling light
    const fill = new THREE.DirectionalLight(new THREE.Color('#dfe8f2'), 0.28);
    fill.position.set(-12, 8, -6);
    fill.target.position.set(0, 1, -24);
    this.scene.add(fill, fill.target);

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
    skyC.width = 64; skyC.height = 512;
    const sg2 = skyC.getContext('2d')!;
    const sgrad = sg2.createLinearGradient(0, 0, 0, 512);
    sgrad.addColorStop(0, '#f7f2e8');
    sgrad.addColorStop(0.42, '#ece7da');
    sgrad.addColorStop(0.54, '#ddd3bf');
    sgrad.addColorStop(0.6, '#b3ab99');
    sgrad.addColorStop(1, '#8d8676');
    sg2.fillStyle = sgrad;
    sg2.fillRect(0, 0, 64, 512);
    const skyTex2 = new THREE.CanvasTexture(skyC);
    skyTex2.colorSpace = THREE.SRGBColorSpace;
    this.skyMat = new THREE.MeshBasicMaterial({ map: skyTex2, side: THREE.BackSide, fog: false, depthWrite: false });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dotTexture(),
      color: new THREE.Color('#ffe9c4'),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }));
    this.sunSprite.scale.set(95, 95, 1);
    this.scene.add(this.sunSprite);

    this.buildFold();
    this.dust = this.buildDust(this.isMobile ? 160 : 300);
    this.scene.add(this.dust);

    this.resize();
    window.addEventListener('resize', this.resize);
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
      uvs.push((x + HW) * 0.16, -z * 0.16 - yOff * 0.16);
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
    this.heightField = new Float32Array((NX + 1) * (NZ + 1));
    this.aoField = new Float32Array((NX + 1) * (NZ + 1));
    this.prelude = 0.12;
    this.recomputeFold();

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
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
      envMapIntensity: 1.0,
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
      envMapIntensity: 0.85,
      vertexColors: true,
      side: THREE.BackSide,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8a8474'),
      bumpMap: porc.bump,
      bumpScale: 0.2,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.7,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, [topMat, underMat, edgeMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // ground apron: the structure sits in a landscape and casts its
    // shadow on it, instead of floating in a void
    const apronTex = porc.map.clone();
    apronTex.repeat.set(90, 90);
    apronTex.needsUpdate = true;
    const apronRough = porc.rough.clone();
    apronRough.repeat.set(90, 90);
    apronRough.needsUpdate = true;
    const apronBump = porc.bump.clone();
    apronBump.repeat.set(90, 90);
    apronBump.needsUpdate = true;
    this.apronMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: apronTex,
      roughnessMap: apronRough,
      bumpMap: apronBump,
      bumpScale: 0.12,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.6,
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
    const swap = (mat: THREE.MeshStandardMaterial, albedo: string, normal: string, rough: string, normalScale: number, disposeBump: boolean, repeat = 1) => {
      load(albedo, true, (t) => { const old = mat.map; mat.map = t; mat.needsUpdate = true; old?.dispose(); }, repeat);
      if (normal) load(normal, false, (t) => {
        const old = mat.normalMap;
        mat.normalMap = t;
        mat.normalScale.set(normalScale, normalScale);
        const oldBump = mat.bumpMap;
        mat.bumpMap = null;
        if (disposeBump) oldBump?.dispose();
        mat.needsUpdate = true;
        old?.dispose();
      }, repeat);
      load(rough, false, (t) => { const old = mat.roughnessMap; mat.roughnessMap = t; mat.needsUpdate = true; old?.dispose(); }, repeat);
    };
    swap(topMat, '/textures/porcelain-albedo.jpg', '/textures/porcelain-normal.jpg', '/textures/porcelain-rough.jpg', 0.55, false);
    swap(underMat, '/textures/underside-albedo.jpg', '/textures/underside-normal.jpg', '/textures/underside-rough.jpg', 0.85, true);
    if (apronMat) swap(apronMat, '/textures/porcelain-albedo.jpg', '', '/textures/porcelain-rough.jpg', 0, false, 90);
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

  private buildDust(count: number) {
    const rand = mulberry32(4242);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 22;
      pos[i * 3 + 1] = 0.4 + rand() * 7;
      pos[i * 3 + 2] = 12 - rand() * 112;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x9a9584,
      size: 0.042,
      map: dotTexture(),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      sizeAttenuation: true,
    });
    return new THREE.Points(geo, mat);
  }

  // ------------------------------------------------------------ public API

  setPointer(nx: number, ny: number) {
    this.pointer.x = nx;
    this.pointer.y = ny;
  }

  /**
   * Approach progress 0..1: stillness → disturbance → monumental reveal.
   * Morphs the surface, thins the fog and swings the sun. The geometry
   * recompute runs in the render loop, only while the value is changing.
   */
  setPrelude(rawP: number) {
    const p = clamp01(rawP);
    if (Math.abs(p - this.prelude) < 0.004) return;
    this.prelude = p;
    this.deformDirty = true;
    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).density = lerp(0.03, 0.02, p);
    }
    this.keyLight.position.set(lerp(17, 9, p), lerp(10, 14, p), lerp(28, 11, p));
    this.keyLight.intensity = lerp(1.9, 2.6, p);
  }

  private recomputeFold() {
    if (!this.foldGeo || !this.vLat || !this.vOff || !this.heightField || !this.aoField) return;
    const NX = this.gridNX;
    const NZ = this.gridNZ;
    const W = NX + 1;
    const zF = PortalScene.Z_FRONT;
    const zB = PortalScene.Z_BACK;
    const HW = PortalScene.HALF_W;
    const d = this.prelude;
    const H = this.heightField;
    const A = this.aoField;
    for (let j = 0; j <= NZ; j++) {
      const z = zF + ((zB - zF) * j) / NZ;
      for (let i = 0; i <= NX; i++) {
        H[j * W + i] = this.surfaceHeight(-HW + (2 * HW * i) / NX, z, d);
      }
    }
    // concavity ambient occlusion: valley floors and crease roots darken,
    // ridge tops stay clean — contact grounding without a post pass
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const c = H[j * W + i];
        const l = H[j * W + Math.max(0, i - 1)];
        const r = H[j * W + Math.min(NX, i + 1)];
        const u = H[Math.max(0, j - 1) * W + i];
        const dn = H[Math.min(NZ, j + 1) * W + i];
        const concavity = (l + r + u + dn) * 0.25 - c;
        A[j * W + i] = Math.min(1, Math.max(0.48, 1 - concavity * 4.6));
      }
    }
    const pos = this.foldGeo.getAttribute('position') as THREE.BufferAttribute;
    const col = this.foldGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const li = this.vLat[v];
      pos.setY(v, H[li] + this.vOff[v]);
      const a = A[li];
      col.setXYZ(v, a, a, a);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.foldGeo.computeVertexNormals();
    this.deformDirty = false;
  }

  setProjectCallback(fn: ((items: ProjectedItem[]) => void) | null) {
    this.projectCallback = fn;
  }

  /** t: 0 = arrival plain, 1 = passed beneath the fold into the underside world. */
  applyCrossing(rawT: number) {
    const t = clamp01(rawT);
    if (t > 0 && this.prelude < 1) {
      this.prelude = 1;
      this.recomputeFold();
    }
    this.crossing = t;
    const e = smooth(t);
    // travel keeps a walker's near-constant velocity; the eased curve is
    // only a whisper on top of linear motion, never a launched tween
    const ce = lerp(t, e, 0.3);

    const baseZ = this.isMobile ? 17.5 : 13.5;
    this.camera.position.set(lerp(0, 0.3, ce), lerp(2.6, 2.1, ce), lerp(baseZ, -8, ce));
    this.lookTarget.set(lerp(0, 0.5, ce), lerp(3.2, 2.3, ce), lerp(0, -40, ce));
    this.camera.fov = lerp(this.isMobile ? 54 : 44, this.isMobile ? 56 : 46, e);
    this.camera.updateProjectionMatrix();

    const bg = PORCELAIN.clone().lerp(DARK_BG, ce);
    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).color.copy(bg);
      (this.scene.fog as THREE.FogExp2).density = lerp(0.02, 0.015, ce);
    }
    // the sun sweeps across the fold as you pass beneath it
    this.keyLight.position.set(lerp(9, -5, ce), lerp(14, 10, ce), lerp(11, -22, ce));
    this.keyLight.target.position.set(0, 1, lerp(-6, -20, ce));
    this.keyLight.intensity = lerp(2.6, 1.25, ce);
    this.worldLight.intensity = lerp(0, 26, smooth(clamp01((t - 0.45) / 0.55)));
    // exposure adapts as the eyes cross from porcelain glare to the dark side
    this.renderer.toneMappingExposure = lerp(1.02, 0.94, ce);
    // the sky itself dims as you pass beneath the fold
    if (this.skyMat) {
      const dim = 1 - ce * 0.985;
      this.skyMat.color.setRGB(dim, dim, dim);
    }
    if (this.sunSprite) (this.sunSprite.material as THREE.SpriteMaterial).opacity = 0.32 * (1 - ce);
    // the surrounding ground falls dark with the interior
    if (this.apronMat) this.apronMat.color.lerpColors(APRON_LIGHT, APRON_DARK, ce);
    this.worldBase = this.camera.position.clone();
  }

  /** p: 0..1 across the journey along the fold. */
  setWorldProgress(rawP: number) {
    this.worldProgress = clamp01(rawP);
    if (this.crossing < 1) this.applyCrossing(1);
    const p = this.worldProgress;
    const e = smooth(p);
    this.camera.position.z = lerp(-8, -93, e);
    this.camera.position.y = 2.15 + Math.sin(p * Math.PI * 3) * 0.4 + Math.sin(p * Math.PI) * 0.45 + Math.sin(clamp01(p / 0.12) * Math.PI) * 0.4;
    this.camera.position.x = Math.sin(p * Math.PI * 2) * 0.85;
    this.lookTarget.set(
      Math.sin(p * Math.PI * 2 + 0.6) * 1.5,
      2.3 + Math.cos(p * Math.PI * 2) * 0.45,
      this.camera.position.z - 14,
    );
    // seamless hand-off from the crossing's final frame — no snap at the seam
    if (p < 0.05) {
      const s = smooth(clamp01(p / 0.05));
      this.camera.position.x = lerp(0.3, this.camera.position.x, s);
      this.lookTarget.x = lerp(0.5, this.lookTarget.x, s);
      this.lookTarget.y = lerp(2.3, this.lookTarget.y, s);
      this.lookTarget.z = lerp(this.camera.position.z - 32, this.lookTarget.z, s);
    }
    // sun continues its arc — light direction is part of the story
    this.keyLight.position.set(lerp(-5, 9, smooth(clamp01((p - 0.45) / 0.55))), 11 - p * 3, lerp(-22, -88, e));
    this.keyLight.target.position.set(0, 1, this.camera.position.z - 6);
    this.keyLight.intensity = lerp(1.25, 2.0, smooth(clamp01((p - 0.5) / 0.5)));
    this.worldLight.position.set(this.camera.position.x, 5, this.camera.position.z - 8);
    this.worldLight.intensity = 28;
    this.renderer.toneMappingExposure = lerp(0.94, 1.0, smooth(p));
    this.worldBase = this.camera.position.clone();
  }

  reset() {
    this.crossing = 0;
    this.discoveryAtt = 0;
    this.discoveryFocus = false;
    this.attInit = false;
    this.attentionLight.intensity = 0;
    this.worldProgress = 0;
    this.worldBase = null;
    this.prelude = -1;
    this.setPrelude(0);
    this.camera.fov = this.isMobile ? 54 : 44;
    this.camera.updateProjectionMatrix();
    this.keyLight.position.set(9, 14, 11);
    this.keyLight.target.position.set(0, 1, -6);
    this.keyLight.intensity = 2.4;
    this.applyCrossing(0);
    this.worldProgress = 0;
    this.worldBase = null;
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
        std.bumpMap?.dispose();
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
    const t = (performance.now() - this.start) / 1000;

    this.pointerSmooth.x += (this.pointer.x - this.pointerSmooth.x) * 0.04;
    this.pointerSmooth.y += (this.pointer.y - this.pointerSmooth.y) * 0.04;

    if (this.deformDirty && this.crossing === 0) this.recomputeFold();

    if (this.crossing === 0) {
      // THE ENDLESS APPROACH: a slow dolly across the plain toward the
      // rising fold. The pointer only leans the gaze; scroll owns travel.
      const p = this.prelude < 0 ? 0 : this.prelude;
      const e = smooth(p);
      const startZ = this.isMobile ? 44 : 40;
      const endZ = this.isMobile ? 17.5 : 13.5;
      this.camera.position.set(
        this.pointerSmooth.x * 0.55 * (1 - e * 0.5),
        lerp(3.7, 2.6, e) - this.pointerSmooth.y * 0.3 * (1 - e * 0.5) + Math.sin(t * 0.4) * 0.05 * (1 - p),
        lerp(startZ, endZ, e),
      );
      this.lookTarget.set(
        this.pointerSmooth.x * 1.2 * (1 - e * 0.6),
        lerp(2.3, 3.2, e) + this.pointerSmooth.y * 0.5 * (1 - e * 0.6),
        lerp(-34, 0, e),
      );
    } else if (this.worldBase) {
      this.camera.position.x = this.worldBase.x + this.pointerSmooth.x * 0.4;
      this.camera.position.y = this.worldBase.y - this.pointerSmooth.y * 0.22;
    }

    this.camera.lookAt(this.lookTarget);
    // free gaze inside the world: the pointer steers the look,
    // scroll still owns the travel (fine pointers only; touch keeps the calm path)
    if (this.crossing >= 1 && this.finePointer) {
      this.camera.rotateY(-this.pointerSmooth.x * 0.38);
      this.camera.rotateX(-this.pointerSmooth.y * 0.14);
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
          this.attPoint.lerp(this.tmpHit, 0.18);
        }
      }
      const dz0 = this.camera.position.z - anchor0.z;
      const inRange = dz0 > -2 && dz0 < 34;
      let attTarget = 0;
      if (hit && inRange) {
        attTarget = clamp01(1 - (this.attPoint.distanceTo(anchor0) - 1.4) / 3.4);
      }
      if (this.discoveryFocus && inRange) attTarget = 1;
      this.discoveryAtt += (attTarget - this.discoveryAtt) * (attTarget > this.discoveryAtt ? 0.045 : 0.025);
      this.attentionLight.position.copy(this.attPoint);
      this.attentionLight.position.y += 1.1;
      this.attentionLight.intensity = hit ? 2.2 + this.discoveryAtt * 9 : Math.max(0, this.attentionLight.intensity - 0.08);
    } else {
      this.discoveryAtt *= 0.9;
      this.attentionLight.intensity = 0;
    }

    // the crease glints: a warm light rides the ridge ahead of the camera
    const sAhead = -this.camera.position.z + 11;
    const cx = this.creaseX(sAhead);
    const cz = this.camera.position.z - 11;
    this.creaseLight.position.set(cx, this.surfaceHeight(cx, cz) + 2.4, cz);
    const crossBoost = this.crossing > 0 && this.crossing < 1 ? Math.sin(this.crossing * Math.PI) * 16 : 0;
    const passBoost = 13 * env(sAhead, 68, 74, 80, 86);
    const approachBoost = this.crossing === 0 ? Math.max(0, this.prelude) * 13 : 0;
    this.creaseLight.intensity = Math.min(26, crossBoost + passBoost + approachBoost + (this.crossing === 0 ? 0.6 : 3));

    if (this.contactMat) {
      this.contactMat.opacity = 0.4 * smooth(clamp01((this.crossing - 0.55) / 0.45));
    }
    if (this.sunSprite) {
      this.sunDirV.copy(this.keyLight.position).sub(this.keyLight.target.position).normalize();
      this.sunSprite.position.copy(this.sunDirV).multiplyScalar(265);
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
