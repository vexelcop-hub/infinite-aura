import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {
  collectNamedMeshes,
  createInstancedFromMesh,
  loadPhotographedModel,
  photographedGroundUrls,
  photographedModelUrl,
  placeObjectOnGround,
  type InstancePlacement,
  type PhotographedModelKind,
} from '../portal/photographedValley';
import {
  PORTAL,
  SITE_H,
  WORLD_SKY_ROTATION_Y,
  WORLD_SUN_DIR,
  buildCameraKeys,
  riverCenterX,
  terrainHeightAt,
  waterYAt,
  type CameraKeys,
} from './worldLayout';

/**
 * THE IMPOSSIBLE PORTAL — opening-sequence scene for `#/world-preview`.
 * Isolated from the shipped Multiportal world (PortalScene untouched):
 * a monumental porcelain portal on a flattened site in a photographed
 * valley, built from the same CC0 pipeline as M30/M31 (scanned trees,
 * grass, sorrel, moss rocks, Ground 013 PBR, HDRI sky/light). All heavy
 * assets stream in after the first frame; every system degrades alone.
 */

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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

export interface WorldSceneOptions {
  isMobile: boolean;
  onReady?: () => void;
}

export class WorldScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private keys: CameraKeys;
  private raf = 0;
  private disposed = false;
  private readyFired = false;
  private progress = 0;
  private idleDrift = true;
  private driftStart = performance.now();
  private group = new THREE.Group();
  private isMobile: boolean;
  private onReady?: () => void;

  constructor(
    private container: HTMLElement,
    opts: WorldSceneOptions,
  ) {
    this.isMobile = opts.isMobile;
    this.onReady = opts.onReady;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.75 : 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // M05 grade correction (from first real frames): the M02 values
    // washed the scene to pale desert — exposure down, fog pushed back
    // and deepened, ambient fill reduced (see buildLights/terrain).
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    // M02: 47° desktop (was a flat 40° telephoto) — nearer, lower opening
    // camera needs the wider perspective to loom rather than present.
    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 55 : 47, 1, 0.3, 1200);
    this.keys = buildCameraKeys(this.isMobile);
    this.scene.fog = new THREE.Fog(new THREE.Color('#aec09e'), 130, 460); // M05 v2: v1 deepening still washed pale in frames — deeper fog/terrain, sky 0.72
    this.scene.add(this.group);

    this.buildLights();
    this.buildFallbackSky();
    this.buildTerrain();
    this.buildRiver();
    this.buildPortal();
    this.loadVegetation();
    this.loadSky();

    this.applyProgress(0);
    this.loop();
    this.onResize();
  }

  // ------------------------------------------------------------------ setup

  private get maxAnisotropy() {
    return Math.min(this.isMobile ? 8 : 16, this.renderer.capabilities.getMaxAnisotropy() || 8);
  }

  private buildLights() {
    const sun = new THREE.DirectionalLight(new THREE.Color('#fff1dd'), 3.2);
    sun.position.copy(WORLD_SUN_DIR).multiplyScalar(140);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.isMobile ? 1024 : 2048, this.isMobile ? 1024 : 2048);
    sun.shadow.camera.left = -80;
    sun.shadow.camera.right = 80;
    sun.shadow.camera.top = 80;
    sun.shadow.camera.bottom = -80;
    sun.shadow.camera.near = 40;
    sun.shadow.camera.far = 320;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.target.position.set(0, 0, -20);
    this.scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(new THREE.Color('#bcd3e8'), new THREE.Color('#77795f'), 0.22);
    this.scene.add(hemi);
  }

  private fallbackSky: THREE.Mesh | null = null;

  private buildFallbackSky() {
    const geo = new THREE.SphereGeometry(520, 32, 16);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const zen = new THREE.Color('#6f9fc4');
    const mid = new THREE.Color('#b9cdd9');
    const hor = new THREE.Color('#e9e6da');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = clamp01(pos.getY(i) / 520);
      if (t < 0.35) c.lerpColors(hor, mid, t / 0.35);
      else c.lerpColors(mid, zen, (t - 0.35) / 0.65);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    this.fallbackSky = new THREE.Mesh(geo, mat);
    this.fallbackSky.renderOrder = -1;
    this.scene.add(this.fallbackSky);
  }

  private loadSky() {
    const url = this.isMobile ? '/environment/kloofendal-43d-clear-1k.hdr' : '/environment/kloofendal-43d-clear-2k.hdr';
    new HDRLoader()
      .loadAsync(url)
      .then((tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        try {
          const rt = pmrem.fromEquirectangular(tex);
          this.scene.environment = rt.texture;
          this.scene.environmentIntensity = 0.4;
        } finally {
          pmrem.dispose();
        }
        this.scene.environmentRotation.set(0, WORLD_SKY_ROTATION_Y, 0);
        this.scene.background = tex;
        this.scene.backgroundIntensity = 0.72;
        this.scene.backgroundRotation.set(0, WORLD_SKY_ROTATION_Y, 0);
        if (this.fallbackSky) {
          this.scene.remove(this.fallbackSky);
          this.fallbackSky.geometry.dispose();
          (this.fallbackSky.material as THREE.Material).dispose();
          this.fallbackSky = null;
        }
      })
      .catch(() => undefined);
  }

  // ---------------------------------------------------------------- terrain

  private buildTerrain() {
    const size = 780;
    const seg = this.isMobile ? 110 : 150;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color('#4b5d35');
    const cLush = new THREE.Color('#3a4b25');
    const cDry = new THREE.Color('#7a7150');
    const cEarth = new THREE.Color('#7d7260');
    const cWet = new THREE.Color('#5c5546');
    const cRock = new THREE.Color('#8b8d84');
    const cForest = new THREE.Color('#2c3c20');
    const cSite = new THREE.Color('#b3ab9c');
    const c = new THREE.Color();
    const CENTER_Z = -110;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i) + CENTER_Z;
      const h = terrainHeightAt(wx, wz);
      pos.setY(i, h);
      const n = 0.5 + 0.5 * vnoise(wx * 0.02 + 7.1, wz * 0.02 - 3.4);
      const n2 = 0.5 + 0.5 * vnoise(wx * 0.09 - 11.2, wz * 0.09 + 5.9);
      // M02: coarse large-scale blotching so the floor never reads flat.
      const n3 = 0.5 + 0.5 * vnoise(wx * 0.008 - 4.6, wz * 0.008 + 9.1);
      c.lerpColors(cGrass, cDry, clamp01(n * 0.7 + n3 * 0.35));
      c.lerp(cLush, clamp01(n2 - 0.35) * 0.55);
      // M02 distant forest mass: deep canopy tone gathering on the valley
      // walls and northern rim (gated by height — the site stays clear).
      if (h > 7) c.lerp(cForest, smooth((h - 7) / 16) * (0.3 + 0.5 * n3));
      const slope =
        Math.abs(terrainHeightAt(wx + 1.5, wz) - h) + Math.abs(terrainHeightAt(wx, wz + 1.5) - h);
      c.lerp(cRock, clamp01((slope - 0.55) * 1.3) * 0.7);
      if (wz < -14) {
        const rd = Math.abs(wx - riverCenterX(wz));
        c.lerp(cWet, smooth((10 - rd) / 7) * 0.75);
      }
      const dSite = Math.hypot(wx, wz);
      c.lerp(cSite, smooth((34 - dSite) / 20) * 0.85);
      // Gravelled arrival walk south of the portal.
      if (wz > 0 && wz < 72 && Math.abs(wx) < 11) {
        c.lerp(cSite, 0.45 * smooth((11 - Math.abs(wx)) / 5) * smooth((72 - wz) / 18));
      }
      c.lerp(cEarth, smooth((h - 9) / 14) * 0.3);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.22,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.position.set(0, 0, CENTER_Z);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Photographic Ground 013 maps stream in over the vertex colours.
    const urls = photographedGroundUrls(this.isMobile);
    const loader = new THREE.TextureLoader();
    const loadTex = (url: string, srgb: boolean) =>
      new Promise<THREE.Texture | null>((resolve) => {
        loader.load(
          url,
          (t) => {
            if (this.disposed) {
              t.dispose();
              resolve(null);
              return;
            }
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(120, 120);
            t.anisotropy = this.maxAnisotropy;
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            resolve(t);
          },
          undefined,
          () => resolve(null),
        );
      });
    void Promise.all([loadTex(urls.color, true), loadTex(urls.normal, false), loadTex(urls.roughness, false)]).then(
      ([color, normal, roughness]) => {
        if (this.disposed || !color) return;
        mat.map = color;
        if (normal) mat.normalMap = normal;
        if (roughness) mat.roughnessMap = roughness;
        mat.needsUpdate = true;
      },
    );
  }

  private buildRiver() {
    const across = [-3.4, -1.7, 0, 1.7, 3.4];
    const positions: number[] = [];
    const indices: number[] = [];
    let row = 0;
    for (let z = -22; z >= -320; z -= 3) {
      const cx = riverCenterX(z);
      const wy = waterYAt(z);
      for (const off of across) {
        const edge = Math.abs(off) > 1.7 ? -0.22 : 0;
        positions.push(cx + off, wy + edge, z);
      }
      if (row > 0) {
        const a = (row - 1) * across.length;
        const b = row * across.length;
        for (let s = 0; s < across.length - 1; s++) {
          indices.push(a + s, b + s, a + s + 1, b + s, b + s + 1, a + s + 1);
        }
      }
      row++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2e4a42'),
      roughness: 0.07,
      metalness: 0,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.94,
    });
    const water = new THREE.Mesh(geo, mat);
    water.receiveShadow = true;
    this.scene.add(water);
  }

  // ----------------------------------------------------------------- portal

  private async porcelainMaps() {
    const suffix = this.isMobile ? '-512' : '';
    const loader = new THREE.TextureLoader();
    const load = (name: string, srgb: boolean) =>
      new Promise<THREE.Texture | null>((resolve) => {
        loader.load(
          `/textures/porcelain-${name}${suffix}.jpg`,
          (t) => {
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            // M02/M05: larger feature scale — first real frames showed
            // the 0.07 repeat still striating at glancing angles
            // (extrude-UV minification). 0.04 ≈ one tile per 25 m.
            t.repeat.set(0.04, 0.04);
            t.anisotropy = this.maxAnisotropy;
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            resolve(t);
          },
          undefined,
          () => resolve(null),
        );
      });
    const [map, normalMap, roughnessMap] = await Promise.all([
      load('albedo', true),
      load('normal', false),
      load('rough', false),
    ]);
    // M02: glazed porcelain, not matte concrete — a whisper of clearcoat
    // sheen over the photographic PBR set, plus the per-vertex weathering
    // gradient baked into the geometry (see weatherGeometry).
    const mat = new THREE.MeshPhysicalMaterial({
      map: map ?? undefined,
      normalMap: normalMap ?? undefined,
      roughnessMap: roughnessMap ?? undefined,
      color: new THREE.Color('#faf8f4'),
      roughness: 0.92,
      metalness: 0,
      // M05: softer normal response — the striations were normal-map
      // streaking at grazing angles on extrude UVs, not surface detail.
      normalScale: new THREE.Vector2(0.4, 0.4),
      clearcoat: 0.3,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.55,
      vertexColors: true,
    });
    return mat;
  }

  private buildPortal() {
    const portal = new THREE.Group();
    portal.position.set(0, SITE_H, 0);
    portal.rotation.y = PORTAL.rotY;
    this.scene.add(portal);

    // M02 weathering: subtle vertical gradient (darker, warmer at the
    // base where ground moisture sits) + faint per-vertex jitter, baked
    // as vertex colours multiplied over the porcelain maps.
    const weatherGeometry = (geo: THREE.BufferGeometry) => {
      geo.computeBoundingBox();
      const minY = geo.boundingBox!.min.y;
      const maxY = geo.boundingBox!.max.y;
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const cols = new Float32Array(posAttr.count * 3);
      const rand = mulberry32(5177);
      const base = new THREE.Color('#ddd8cc');
      const top = new THREE.Color('#ffffff');
      const c = new THREE.Color();
      for (let i = 0; i < posAttr.count; i++) {
        const t = clamp01((posAttr.getY(i) - minY) / Math.max(1, maxY - minY));
        c.lerpColors(base, top, Math.pow(t, 1.4));
        const j = 0.985 + rand() * 0.03;
        cols[i * 3] = c.r * j;
        cols[i * 3 + 1] = c.g * j;
        cols[i * 3 + 2] = c.b * j;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      return geo;
    };

    const extrude = (shape: THREE.Shape, depth: number = PORTAL.depth) => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        // M02: softer, more sculptural edge than the old 0.3 m chamfer.
        bevelThickness: 0.45,
        bevelSize: 0.45,
        bevelSegments: 3,
        steps: 1,
      });
      geo.translate(0, 0, -depth / 2);
      return weatherGeometry(geo);
    };

    // Left pylon (M02): a tapered blade — bowed outer edge, scooped inner
    // edge, slight westward lean, diagonal-cut peak. No straight slab.
    const leftShape = new THREE.Shape();
    leftShape.moveTo(-16.5, 0);
    leftShape.lineTo(-8.5, 0);
    leftShape.quadraticCurveTo(-9.3, 16, -10.6, 29);
    leftShape.lineTo(-13.4, 34.5);
    leftShape.lineTo(-16.8, 32.2);
    leftShape.quadraticCurveTo(-19.4, 16, -16.5, 0);

    // Right pylon (M02): shorter, with a stronger inward scoop.
    const rightShape = new THREE.Shape();
    rightShape.moveTo(8.5, 0);
    rightShape.lineTo(15, 0);
    rightShape.quadraticCurveTo(14.2, 14, 12.6, 24.5);
    rightShape.lineTo(11.2, 26.5);
    rightShape.quadraticCurveTo(9.2, 12, 8.5, 0);

    // Lintel (M02): one swept wing — deep at the west root, tapering to a
    // thin blade tip cantilevered well beyond the right pylon.
    const lintelShape = new THREE.Shape();
    lintelShape.moveTo(-19.5, 26.5);
    lintelShape.quadraticCurveTo(2, 23.2, PORTAL.bladeTipX, 20.6);
    lintelShape.lineTo(PORTAL.bladeTipX, 22.1);
    lintelShape.quadraticCurveTo(2, 27.8, -14, 33.5);
    lintelShape.lineTo(-19.5, 31.2);
    lintelShape.closePath();

    // Fin (M02): a single swept sail rising from the lintel root — the
    // silhouette's apex, and the gesture the opening framing leans on.
    const finShape = new THREE.Shape();
    finShape.moveTo(-16.5, 30.5);
    finShape.quadraticCurveTo(-15.5, 37, -12.2, 41);
    finShape.quadraticCurveTo(-9.8, 36.5, -8.2, 32.5);
    finShape.lineTo(-16.5, 30.5);

    const parts: THREE.Mesh[] = [];
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      portal.add(m);
      parts.push(m);
      return m;
    };
    const porcelainFallback = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f2efe7'),
      roughness: 0.92,
      vertexColors: true,
    });
    const left = add(extrude(leftShape), porcelainFallback);
    const right = add(extrude(rightShape), porcelainFallback);
    const lintel = add(extrude(lintelShape), porcelainFallback);
    const fin = add(extrude(finShape, 2.4), porcelainFallback);
    void left;
    void right;
    void lintel;
    void fin;

    // Dark throat lining (soft-black plaster) inside the passage.
    const darkMat = new THREE.MeshStandardMaterial({
      // M05: warm soft-black — the M02 value rendered slate blue-grey
      // under hemisphere light, clashing with the warm shell.
      color: new THREE.Color('#6a6355'),
      roughness: 0.96,
      metalness: 0,
      envMapIntensity: 0.16,
    });
    const lining = (w: number, h: number) => {
      const g = new THREE.PlaneGeometry(w, h);
      const m = new THREE.Mesh(g, darkMat);
      m.receiveShadow = true;
      portal.add(m);
      return m;
    };
    const leftWall = lining(PORTAL.depth - 0.4, 24);
    leftWall.position.set(-9.15, 12, 0);
    leftWall.quaternion
      .setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.058)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
    const rightWall = lining(PORTAL.depth - 0.4, 21);
    rightWall.position.set(9.1, 10.5, 0);
    rightWall.quaternion
      .setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.085)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2));
    const ceiling = lining(17.4, PORTAL.depth - 0.4);
    ceiling.geometry.rotateX(Math.PI / 2);
    ceiling.position.set(0, 23.2, 0);
    ceiling.rotation.z = -0.175;

    // M05: the M02 recessed inner frame was removed — in the first real
    // frames its shadowed boxes read as foreign slate inserts and a
    // black header void, fighting the porcelain shell. Layered depth
    // now comes from the passage bevels and lining alone.

    // Plinth + broad threshold steps.
    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#bdb6a6'),
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.35,
    });
    // M02: lower, broader threshold — a ground plane the monument rests
    // on, not a building entrance podium.
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(52, 0.55, 21), stoneMat);
    plinth.position.set(0, 0.28, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    portal.add(plinth);
    for (const s of [1, -1]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(36, 0.3, 3.2), stoneMat);
      step.position.set(0, 0.15, s * (10.5 + 1.6));
      step.receiveShadow = true;
      step.castShadow = true;
      portal.add(step);
    }

    // Photographic porcelain maps stream in over the plain fallback.
    void this.porcelainMaps().then((mat) => {
      if (this.disposed) return;
      for (const p of parts) p.material = mat;
    });
  }

  // -------------------------------------------------------------- vegetation

  private treeAnchors(): { x: number; z: number; rotY: number; scale: number; species: 1 | 2 }[] {
    const rand = mulberry32(4711);
    const anchors: { x: number; z: number; rotY: number; scale: number; species: 1 | 2 }[] = [
      // M02 heroes: larger, and a third framing the opening's east edge.
      { x: 17, z: 26, rotY: 2.1, scale: 1.9, species: 1 },
      { x: -19, z: 18, rotY: 5.0, scale: 2.5, species: 2 },
      { x: 27, z: 41, rotY: 3.9, scale: 2.0, species: 2 },
    ];
    const centers: [number, number][] = [
      [24, 48], [-26, 40], [34, 8], [-32, -6], [40, -40], [-38, -52],
      [-24, -70], [26, -95], [-30, -130], [20, -150], [-16, -185], [30, -175],
      // M02 riverbank lines so the first reveal reads as a wooded valley.
      [-14, -42], [18, -58], [-20, -88], [14, -118], [-12, -152],
    ];
    const rise = (x: number, z: number) =>
      Math.abs(terrainHeightAt(x + 1.2, z) - terrainHeightAt(x - 1.2, z)) +
      Math.abs(terrainHeightAt(x, z + 1.2) - terrainHeightAt(x, z - 1.2));
    for (const [cx, cz] of centers) {
      const n = this.isMobile ? 1 + Math.floor(rand() * 2) : 3 + Math.floor(rand() * 2);
      for (let i = 0; i < n; i++) {
        const x = cx + (rand() - 0.5) * 18;
        const z = cz + (rand() - 0.5) * 18;
        if (Math.hypot(x, z) < 26) continue;
        if (rise(x, z) > 3.2) continue;
        if (anchors.some((a) => (a.x - x) ** 2 + (a.z - z) ** 2 < 64)) continue;
        const species: 1 | 2 = rand() < 0.5 ? 1 : 2;
        anchors.push({
          x,
          z,
          rotY: rand() * Math.PI * 2,
          scale: species === 1 ? 1.2 + rand() * 0.65 : 1.75 + rand() * 0.95,
          species,
        });
      }
    }
    return anchors;
  }

  private loadVegetation() {
    const load = async (kind: PhotographedModelKind) => {
      try {
        return await loadPhotographedModel(photographedModelUrl(kind, this.isMobile), this.maxAnisotropy);
      } catch {
        return null;
      }
    };
    void Promise.all([load('tree'), load('tree2'), load('grass'), load('sorrel'), load('rock')]).then(
      ([tree, tree2, grass, sorrel, rock]) => {
        if (this.disposed) return;
        if (tree) this.addTrees(tree, 1);
        if (tree2) this.addTrees(tree2, 2);
        if (grass) this.addGrass(grass);
        if (sorrel) this.addSorrel(sorrel);
        if (rock) this.addRocks(rock);
      },
    );
  }

  private addTrees(model: THREE.Group, species: 1 | 2) {
    for (const p of this.treeAnchors()) {
      if (p.species !== species) continue;
      const tree = model.clone(true);
      tree.name = species === 1 ? 'island-tree-01' : 'island-tree-02';
      tree.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.frustumCulled = true;
      });
      placeObjectOnGround(tree, { x: p.x, z: p.z, rotY: p.rotY, scale: p.scale, bury: 0.05 }, (x, z) =>
        terrainHeightAt(x, z),
      );
      this.group.add(tree);
    }
  }

  private slopeRise(x: number, z: number) {
    return (
      Math.abs(terrainHeightAt(x + 1.2, z) - terrainHeightAt(x - 1.2, z)) +
      Math.abs(terrainHeightAt(x, z + 1.2) - terrainHeightAt(x, z - 1.2))
    );
  }

  private addGrass(model: THREE.Group) {
    const sources = collectNamedMeshes(model, (name) => name.startsWith('grass_medium_01_'));
    if (!sources.length) return;
    const rand = mulberry32(8811);
    const anchors = this.treeAnchors();
    const bySource = new Map<THREE.Mesh, { placement: InstancePlacement; tint: THREE.Color }[]>();
    const target = this.isMobile ? 130 : 300;
    let placed = 0;
    let attempts = 0;
    while (placed < target && attempts < target * 12) {
      attempts++;
      let gx: number;
      let gz: number;
      if (rand() < 0.5 && anchors.length) {
        const a = anchors[Math.floor(rand() * anchors.length)];
        gx = a.x + (rand() + rand() - 1) * 8;
        gz = a.z + (rand() + rand() - 1) * 8;
      } else {
        gx = (rand() < 0.5 ? -1 : 1) * (9 + Math.pow(rand(), 1.3) * 68);
        gz = 66 - rand() * 260;
      }
      if (Math.hypot(gx, gz) < 24) continue;
      if (gz < -14 && Math.abs(gx - riverCenterX(gz)) < 5.5) continue;
      if (this.slopeRise(gx, gz) > 3.4) continue;
      const scale = 1.05 + rand() * 1.15;
      const source = sources[placed % sources.length];
      const list = bySource.get(source) ?? [];
      list.push({
        placement: { x: gx, y: terrainHeightAt(gx, gz) - 0.03 * scale, z: gz, rotY: rand() * Math.PI * 2, scale },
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
        this.group.add(inst);
      }
    }
  }

  private addSorrel(model: THREE.Group) {
    const sources = collectNamedMeshes(model, (name) => name.startsWith('shrub_sorrel_01_'));
    if (!sources.length) return;
    const rand = mulberry32(2213);
    const bySource = new Map<THREE.Mesh, InstancePlacement[]>();
    let idx = 0;
    const centers = this.isMobile ? 10 : 18;
    for (let cxi = 0; cxi < centers; cxi++) {
      const cx = (rand() < 0.5 ? -1 : 1) * (17 + Math.pow(rand(), 1.3) * 46);
      const cz = 55 - rand() * 210;
      for (let i = 0; i < 3; i++) {
        const gx = cx + (rand() - 0.5) * 3.6;
        const gz = cz + (rand() - 0.5) * 3.6;
        if (Math.hypot(gx, gz) < 24) continue;
        if (gz < -14 && Math.abs(gx - riverCenterX(gz)) < 6) continue;
        // M05: was 4.5–9× — giant magenta blooms at frame edges in the
        // captures. 2.2–3.5× reads as flowering groundcover instead.
        const scale = 2.2 + rand() * 1.3;
        const source = sources[idx % sources.length];
        const list = bySource.get(source) ?? [];
        list.push({ x: gx, y: terrainHeightAt(gx, gz) - 0.02 * scale, z: gz, rotY: rand() * Math.PI * 2, scale });
        bySource.set(source, list);
        idx++;
      }
    }
    for (const [source, placements] of bySource) {
      const inst = createInstancedFromMesh(source, placements, 'shrub-sorrel-01');
      if (inst) {
        inst.castShadow = false;
        this.group.add(inst);
      }
    }
  }

  private addRocks(model: THREE.Group) {
    const sources = collectNamedMeshes(model, (name) => name.includes('rock_moss_set_02_rock'));
    if (!sources.length) return;
    const rand = mulberry32(9917);
    const placed: { x: number; z: number }[] = [];
    // M02: hand-placed moss rocks grounding the plinth corners in the site.
    const handPlaced: { x: number; z: number; scale: number }[] = [
      { x: 28, z: 14, scale: 1.15 },
      { x: -29, z: 10, scale: 0.95 },
      { x: 26, z: -15, scale: 1.3 },
      { x: -24, z: -13, scale: 0.8 },
    ];
    for (const hp of handPlaced) {
      const rock = sources[Math.floor(rand() * sources.length)].clone();
      rock.name = 'rock-moss-set-02';
      rock.frustumCulled = true;
      placeObjectOnGround(
        rock,
        { x: hp.x, z: hp.z, rotY: rand() * Math.PI * 2, scale: hp.scale, bury: 0.06 + hp.scale * 0.05 },
        (gx, gz) => terrainHeightAt(gx, gz),
      );
      this.group.add(rock);
      placed.push({ x: hp.x, z: hp.z });
    }
    const target = this.isMobile ? 12 : 20;
    let attempts = 0;
    while (placed.length < target && attempts < target * 16) {
      attempts++;
      let x: number;
      let z: number;
      if (rand() < 0.6) {
        z = -30 - rand() * 190;
        x = riverCenterX(z) + (rand() < 0.5 ? -1 : 1) * (5.5 + rand() * 3.5);
      } else {
        x = (rand() < 0.5 ? -1 : 1) * (15 + rand() * 55);
        z = 50 - rand() * 220;
      }
      if (Math.hypot(x, z) < 25) continue;
      if (this.slopeRise(x, z) > 3.2) continue;
      if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 36)) continue;
      placed.push({ x, z });
      const scale = 0.5 + rand() * 0.85;
      const source = sources[Math.floor(rand() * sources.length)];
      const rock = source.clone();
      rock.name = 'rock-moss-set-02';
      rock.frustumCulled = true;
      placeObjectOnGround(
        rock,
        { x, z, rotY: rand() * Math.PI * 2, scale, bury: 0.06 + scale * 0.05 },
        (gx, gz) => terrainHeightAt(gx, gz),
      );
      this.group.add(rock);
    }
  }

  // ------------------------------------------------------------------- loop

  setProgress(u: number) {
    this.progress = clamp01(u);
    // First real scroll ends the idle drift for good — the journey is the
    // visitor's from here (the opening frame stays still while they study).
    if (u > 0.002) this.idleDrift = false;
    this.applyProgress(this.progress);
  }

  private applyProgress(u: number) {
    const p = this.keys.pos.getPointAt(clamp01(u));
    const l = this.keys.look.getPointAt(clamp01(u));
    this.camera.position.copy(p);
    this.camera.lookAt(l);
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.idleDrift && this.progress < 0.002) {
      // M02 pre-scroll life: a slow breathing drift (±0.9 m over ~30 s) so
      // the first frame feels alive and monumental before any scroll.
      // Reduced-motion visitors never reach this scene (static fallback),
      // so this motion is opt-out by platform preference already.
      const t = performance.now() - this.driftStart;
      const p = this.keys.pos.getPointAt(0);
      const l = this.keys.look.getPointAt(0);
      this.camera.position.set(
        p.x + Math.sin(t * 0.00021) * 0.9,
        p.y + Math.sin(t * 0.00013 + 1.7) * 0.35,
        p.z + Math.cos(t * 0.00017) * 0.6,
      );
      this.camera.lookAt(l);
    }
    this.renderer.render(this.scene, this.camera);
    if (!this.readyFired) {
      this.readyFired = true;
      this.onReady?.();
    }
  };

  onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        m.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
