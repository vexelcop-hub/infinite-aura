import * as THREE from 'three';

/**
 * THE FOLD — Milestone 03.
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

/** Subtle plaster / woven noise texture, generated on a canvas (no assets). */
function noiseTexture(base: string, speck: string, seed: number, blotch: string) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  const rand = mulberry32(seed);
  // soft tonal blotches
  for (let i = 0; i < 26; i++) {
    const x = rand() * S, y = rand() * S, r = 40 + rand() * 130;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, blotch);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // fine grain
  ctx.fillStyle = speck;
  for (let i = 0; i < 9000; i++) {
    ctx.globalAlpha = 0.03 + rand() * 0.07;
    ctx.fillRect(rand() * S, rand() * S, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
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

  private alcoves: Alcove[] = [];
  private projectCallback: ((items: ProjectedItem[]) => void) | null = null;
  private keyLight: THREE.DirectionalLight;
  private creaseLight: THREE.PointLight;
  private worldLight: THREE.PointLight;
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
  private foldXZ: Float32Array | null = null;
  private start = performance.now();

  private static readonly HALF_W = 15;
  private static readonly Z_FRONT = 20;
  private static readonly Z_BACK = -112;

  constructor(container: HTMLElement, opts: { onReady?: () => void } = {}) {
    this.container = container;
    this.onReady = opts.onReady;
    this.isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.6 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.display = 'block';

    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 54 : 44, 1, 0.1, 340);
    this.camera.position.set(0, 2.6, this.isMobile ? 17.5 : 13.5);

    this.scene.background = PORCELAIN.clone();
    this.scene.fog = new THREE.FogExp2(PORCELAIN.clone(), 0.02);

    this.scene.add(new THREE.HemisphereLight(OFFWHITE, new THREE.Color('#aca696'), 0.75));

    // the sun — travels with the visitor's progress
    this.keyLight = new THREE.DirectionalLight(new THREE.Color('#fff1da'), 2.4);
    this.keyLight.position.set(9, 14, 11);
    this.keyLight.castShadow = true;
    const sz = this.isMobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(sz, sz);
    Object.assign(this.keyLight.shadow.camera, { left: -17, right: 17, top: 17, bottom: -10, far: 60 });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.target.position.set(0, 1, -6);
    this.scene.add(this.keyLight, this.keyLight.target);

    // a warm glint that rides the crease just ahead of the camera
    this.creaseLight = new THREE.PointLight(new THREE.Color('#ffe3ba'), 0, 20, 1.7);
    this.scene.add(this.creaseLight);

    // gentle fill inside the fold's shadow so the underside stays readable
    this.worldLight = new THREE.PointLight(new THREE.Color('#d9e2ee'), 0, 40, 1.4);
    this.worldLight.position.set(0, 5, -16);
    this.scene.add(this.worldLight);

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
   * `d` is the prelude deformation (0 = stillness, 1 = fully formed world):
   * during the arrival scroll the canopy rises, the Crease gains relief and
   * distant fold formations emerge from the plain. At d=1 this is the world
   * geometry used everywhere else.
   */
  private surfaceHeight(x: number, z: number, d = 1) {
    const s = -z;
    const hw = PortalScene.HALF_W;
    const ax = Math.abs(x) / hw;
    let h = 0;

    // gentle arrival undulation, only toward the far edges
    h += 0.35 * Math.sin(x * 0.12) * Math.cos(z * 0.06) * smooth((Math.abs(x) - 6) / 8);

    // distant fold formations emerging from the plain (prelude disturbance)
    const far = env(s, 34, 52, 74, 96);
    if (far > 0.001 && d > 0.001) {
      h += d * far * 1.9 * (0.6 + 0.4 * Math.sin(x * 0.07 + 1.3)) * smooth((Math.abs(x) - 3) / 7);
    }

    // THE FOLD overhead (arrival portal): a canopy rising from the left,
    // its leading edge a diagonal the camera slips beneath on the right.
    // In stillness it is a low, barely perceptible swell; the journey raises it.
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
    const NX = this.isMobile ? 44 : 60;
    const NZ = this.isMobile ? 170 : 230;
    const zF = PortalScene.Z_FRONT;
    const zB = PortalScene.Z_BACK;
    const positions: number[] = [];
    const uvs: number[] = [];
    const d0 = 0.12; // stillness: the fold is barely there at first
    const P = (i: number, j: number) => {
      const x = -PortalScene.HALF_W + (2 * PortalScene.HALF_W * i) / NX;
      const z = zF + ((zB - zF) * j) / NZ;
      return [x, this.surfaceHeight(x, z, d0), z] as const;
    };
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1);
        // two triangles per cell — non-indexed so every facet is flat-shaded
        for (const p of [a, b, c, b, d, c]) {
          positions.push(p[0], p[1], p[2]);
          uvs.push((p[0] + PortalScene.HALF_W) * 0.16, -p[2] * 0.16);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    this.foldGeo = geo;
    const posAttr = geo.getAttribute('position');
    const xz = new Float32Array(posAttr.count * 2);
    for (let vi = 0; vi < posAttr.count; vi++) {
      xz[vi * 2] = posAttr.getX(vi);
      xz[vi * 2 + 1] = posAttr.getZ(vi);
    }
    this.foldXZ = xz;

    const porcelainTex = noiseTexture('#f4f1e9', '#8f897b', 101, 'rgba(190,182,160,0.10)');
    const blackTex = noiseTexture('#2b2b2b', '#000000', 707, 'rgba(255,255,255,0.05)');

    const topMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eae8e1'),
      map: porcelainTex,
      bumpMap: porcelainTex,
      bumpScale: 0.22,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.FrontSide,
    });
    const underMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a2a2a'),
      map: blackTex,
      roughness: 0.34,
      metalness: 0.32,
      side: THREE.BackSide,
    });
    const top = new THREE.Mesh(geo, topMat);
    const under = new THREE.Mesh(geo, underMat);
    top.receiveShadow = true;
    top.castShadow = true;
    under.receiveShadow = true;
    this.scene.add(top, under);

    // garment moments — anchored in valleys / on creases of the surface
    const defs: [number, number][] = [
      [-3.6, -32], // Eclipse Tee — valley one, lying on the left slope
      [3.6, -62], // Raw Selvedge — on valley two's crease
      [-2.8, -86], // Cuban Chain — valley three, small and precise
    ];
    for (const [x, z] of defs) {
      const y = this.surfaceHeight(x, z);
      this.alcoves.push({
        anchor: new THREE.Vector3(x, y + 0.15, z),
        normal: this.surfaceNormal(x, z),
      });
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
      size: 0.05,
      map: dotTexture(),
      transparent: true,
      opacity: 0.45,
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
   * Prelude progress 0..1: stillness → disturbance → portal discovery.
   * Morphs the surface (canopy rises, crease gains relief, distant folds
   * emerge), thins the fog and swings the sun. Geometry recompute happens
   * in the render loop, only while the value is changing.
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
    this.keyLight.intensity = lerp(1.7, 2.4, p);
  }

  private recomputeFold() {
    if (!this.foldGeo || !this.foldXZ) return;
    const attr = this.foldGeo.getAttribute('position');
    const d = this.prelude;
    for (let vi = 0; vi < attr.count; vi++) {
      const x = this.foldXZ[vi * 2];
      const z = this.foldXZ[vi * 2 + 1];
      attr.setY(vi, this.surfaceHeight(x, z, d));
    }
    attr.needsUpdate = true;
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

    const baseZ = this.isMobile ? 17.5 : 13.5;
    this.camera.position.set(lerp(0, 0.3, e), lerp(2.6, 2.1, e), lerp(baseZ, -8, e));
    this.lookTarget.set(lerp(0, 0.5, e), lerp(3.2, 2.3, e), lerp(0, -40, e));
    this.camera.fov = lerp(this.isMobile ? 54 : 44, 57, e);
    this.camera.updateProjectionMatrix();

    const bg = PORCELAIN.clone().lerp(DARK_BG, e);
    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).color.copy(bg);
      (this.scene.fog as THREE.FogExp2).density = lerp(0.02, 0.015, e);
    }
    // the sun sweeps across the fold as you pass beneath it
    this.keyLight.position.set(lerp(9, -5, e), lerp(14, 10, e), lerp(11, -22, e));
    this.keyLight.target.position.set(0, 1, lerp(-6, -20, e));
    this.keyLight.intensity = lerp(2.4, 1.15, e);
    this.worldLight.intensity = lerp(0, 26, smooth(clamp01((t - 0.45) / 0.55)));
    this.worldBase = this.camera.position.clone();
  }

  /** p: 0..1 across the journey along the fold. */
  setWorldProgress(rawP: number) {
    this.worldProgress = clamp01(rawP);
    if (this.crossing < 1) this.applyCrossing(1);
    const p = this.worldProgress;
    const e = smooth(p);
    this.camera.position.z = lerp(-8, -93, e);
    this.camera.position.y = 2.15 + Math.sin(p * Math.PI * 3) * 0.4 + Math.sin(p * Math.PI) * 0.45;
    this.camera.position.x = Math.sin(p * Math.PI * 2) * 0.85;
    this.lookTarget.set(
      Math.sin(p * Math.PI * 2 + 0.6) * 1.5,
      2.3 + Math.cos(p * Math.PI * 2) * 0.45,
      this.camera.position.z - 14,
    );
    // sun continues its arc — light direction is part of the story
    this.keyLight.position.set(lerp(-5, 9, smooth(clamp01((p - 0.45) / 0.55))), 11 - p * 3, lerp(-22, -88, e));
    this.keyLight.target.position.set(0, 1, this.camera.position.z - 6);
    this.keyLight.intensity = lerp(1.15, 1.9, smooth(clamp01((p - 0.5) / 0.5)));
    this.worldLight.position.set(this.camera.position.x, 5, this.camera.position.z - 8);
    this.worldLight.intensity = 26;
    this.worldBase = this.camera.position.clone();
  }

  reset() {
    this.crossing = 0;
    this.worldProgress = 0;
    this.worldBase = null;
    this.prelude = -1; // force setPrelude(0) to recompute the still surface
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

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const t = (performance.now() - this.start) / 1000;

    this.pointerSmooth.x += (this.pointer.x - this.pointerSmooth.x) * 0.04;
    this.pointerSmooth.y += (this.pointer.y - this.pointerSmooth.y) * 0.04;

    if (this.deformDirty && this.crossing === 0) this.recomputeFold();

    if (this.crossing === 0) {
      // PRELUDE: a slow dolly across the plain toward the rising fold.
      // Camera owns z; the pointer only leans the gaze (stillness → intent).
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
    // passing beneath the fold rolls the horizon a few degrees — you feel it
    if (this.crossing > 0 && this.crossing < 1) {
      this.camera.rotateZ(Math.sin(this.crossing * Math.PI) * 0.07);
    }

    // the crease glints: a warm light rides the ridge ahead of the camera
    const sAhead = -this.camera.position.z + 11;
    const cx = this.creaseX(sAhead);
    const cz = this.camera.position.z - 11;
    this.creaseLight.position.set(cx, this.surfaceHeight(cx, cz) + 2.4, cz);
    const crossBoost = this.crossing > 0 && this.crossing < 1 ? Math.sin(this.crossing * Math.PI) * 16 : 0;
    const passBoost = 13 * env(sAhead, 68, 74, 80, 86);
    // during the prelude the glint is born: nothing → a travelling highlight
    const preludeBoost = this.crossing === 0 ? Math.max(0, this.prelude) * 13 : 0;
    this.creaseLight.intensity = Math.min(26, crossBoost + passBoost + preludeBoost + (this.crossing === 0 ? 0.6 : 3));

    this.dust.rotation.y = t * 0.006;

    this.renderer.render(this.scene, this.camera);

    if (this.projectCallback && this.crossing >= 1 && this.alcoves.length) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.updateMatrixWorld();
      const items: ProjectedItem[] = this.alcoves.map((a) => {
        const v = a.anchor.clone().project(this.camera);
        const dz = this.camera.position.z - a.anchor.z;
        const opacity = clamp01((26 - dz) / 10) * clamp01((dz + 2.5) / 4.5) * (v.z < 1 ? 1 : 0);
        const dist = this.camera.position.distanceTo(a.anchor);
        const rise = clamp01((17 - dz) / 9);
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
