import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {
  collectNamedMeshes,
  createInstancedFromMesh,
  loadPhotographedModel,
  photographedModelUrl,
  placeObjectOnGround,
  type InstancePlacement,
  type PhotographedModelKind,
} from '../portal/photographedValley';
import {
  FOREST_END_U,
  HEIGHTS_END_U,
  OPENING_END_U,
  WATER_END_U,
  PORTAL,
  SITE_H,
  VALLEY,
  VALLEY_END_U,
  WORLD_SKY_ROTATION_Y,
  WORLD_SUN_DIR,
  buildCameraKeys,
  buildForestCameraKeys,
  buildDestinationCameraKeys,
  buildHeightsCameraKeys,
  buildValleyCameraKeys,
  buildWaterCameraKeys,
  greatWaterLevelAt,
  pathCenterX,
  riverCenterX,
  riverHalfWidthAt,
  terrainHeightAt,
  terrainSplatWeights,
  valleyLakeBandAt,
  waterYAt,
  type CameraKeys,
} from './worldLayout';

/**
 * THE IMPOSSIBLE PORTAL + THE VALLEY + THE FOREST + THE WATER +
 * THE HEIGHTS + THE DESTINATION — scene for `#/world-preview`. Six
 * continuous chapters on one world: the porcelain portal opening,
 * the valley (M06), the forest (M07), the great water (M08), the
 * heights (M09: massif + Sky Stair) and the destination (M10: calm
 * stone terrace amphitheatre where the journey resolves into the
 * fashion editorial), built from the CC0 scanned pipeline. All
 * heavy assets stream in after the first frame; every system
 * degrades alone.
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

/** M11 grade: base toneMappingExposure (the crossing dip scales from it). */
const BASE_EXPOSURE = 1.12;

export class WorldScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private keys: CameraKeys;
  private valleyKeys: CameraKeys;
  private forestKeys: CameraKeys;
  private waterKeys: CameraKeys;
  private heightsKeys: CameraKeys;
  private destinationKeys: CameraKeys;
  private terrainUniforms: Record<string, THREE.IUniform> | null = null;
  private portalInv = new THREE.Matrix4();
  private sun!: THREE.DirectionalLight;
  private waterTime = { value: 0 };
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
    this.renderer.toneMappingExposure = BASE_EXPOSURE;
    container.appendChild(this.renderer.domElement);

    // M02: 47° desktop (was a flat 40° telephoto) — nearer, lower opening
    // camera needs the wider perspective to loom rather than present.
    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 60 : 47, 1, 0.3, 2000);
    this.keys = buildCameraKeys(this.isMobile);
    this.valleyKeys = buildValleyCameraKeys(this.isMobile);
    this.forestKeys = buildForestCameraKeys(this.isMobile);
    this.waterKeys = buildWaterCameraKeys(this.isMobile);
    this.heightsKeys = buildHeightsCameraKeys(this.isMobile);
    this.destinationKeys = buildDestinationCameraKeys(this.isMobile);
    // M06: aerial perspective now spans the whole valley (lake → headwall
    // → distant ridges) instead of the M05 opening-only band.
    // M11 grade rebalance (evidence: M05 wash still present): fog starts
    // later and ends farther so mid-ground ecology keeps its colour.
    this.scene.fog = new THREE.Fog(new THREE.Color('#a9bda0'), 210, 1300);
    this.scene.add(this.group);

    this.buildLights();
    this.buildFallbackSky();
    this.buildTerrain();
    this.buildRiver();
    this.buildGreatWater();
    this.buildHeightsTerrain();
    this.buildSkyStair();
    this.buildDestinationTerrace();
    this.buildValleyPath();
    this.buildDistantRidges();
    this.buildForestTimber();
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
    const sun = new THREE.DirectionalLight(new THREE.Color('#fff1dd'), 3.45);
    this.sun = sun;
    sun.position.copy(WORLD_SUN_DIR).multiplyScalar(240);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.isMobile ? 1024 : 2048, this.isMobile ? 1024 : 2048);
    // M07: the shadow frustum now follows the camera focus (snapped to
    // texel grid in updateSunFocus), so canopy shadows stay present
    // from the portal to the deep forest at constant texel density —
    // instead of a static ±80 m box that only ever covered the opening.
    sun.shadow.camera.left = -85;
    sun.shadow.camera.right = 85;
    sun.shadow.camera.top = 85;
    sun.shadow.camera.bottom = -85;
    sun.shadow.camera.near = 60;
    sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.target.position.set(0, 0, -20);
    this.scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(new THREE.Color('#bcd3e8'), new THREE.Color('#6f7a58'), 0.34);
    this.scene.add(hemi);
  }

  /** Glide the shadow camera with the view, snapped to the texel grid. */
  private updateSunFocus() {
    const dir = WORLD_SUN_DIR;
    const view = new THREE.Vector3();
    this.camera.getWorldDirection(view);
    const focus = this.camera.position.clone().addScaledVector(view, 48);
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const up2 = new THREE.Vector3().crossVectors(right, dir).normalize();
    const texel = 170 / (this.isMobile ? 1024 : 2048);
    const rx = Math.round(focus.dot(right) / texel) * texel;
    const ry = Math.round(focus.dot(up2) / texel) * texel;
    const snapped = new THREE.Vector3()
      .addScaledVector(right, rx)
      .addScaledVector(up2, ry)
      .addScaledVector(dir, focus.dot(dir));
    this.sun.target.position.copy(snapped);
    this.sun.position.copy(snapped).addScaledVector(dir, 240);
    this.sun.target.updateMatrixWorld();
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

  /**
   * M11: steep faces stretch the photographic ground maps into vertical
   * streaks (evidence frames 06/09/10). Fade map influence by world
   * slope — darkening toward the vertex-colour rock — so cliffs read
   * as shaded rock instead of rain-streaked texture.
   */
  /**
   * Phase 01 — photographic terrain layer textures (CC0 PolyHaven via
   * mirror; see public/textures/terrain-ph01/ATTRIBUTION.md). Created
   * once with neutral placeholder images so the material compiles and
   * shades correctly (vertex-colour look) while the real maps stream
   * in underneath. World-space UVs in the shader mean one texture set
   * serves both terrain meshes with no repeat conflicts.
   */
  private makeTerrainUniforms(): Record<string, THREE.IUniform> {
    const mk = (layer: string, kind: 'diff' | 'nor') => {
      const res = kind === 'diff' && !this.isMobile ? '2k' : '1k';
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      const g = c.getContext('2d')!;
      g.fillStyle = kind === 'diff' ? '#ffffff' : '#8080ff';
      g.fillRect(0, 0, 4, 4);
      const tex = new THREE.Texture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = this.maxAnisotropy;
      if (kind === 'diff') tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      new THREE.TextureLoader().load(
        `/textures/terrain-ph01/${layer}-${kind}-${res}.jpg`,
        (loaded) => {
          if (this.disposed) return;
          tex.image = loaded.image as unknown as HTMLCanvasElement;
          tex.needsUpdate = true;
        },
      );
      return { value: tex };
    };
    return {
      tGrassD: mk('grass', 'diff'),
      tSoilD: mk('soil', 'diff'),
      tRockD: mk('rock', 'diff'),
      tScreeD: mk('scree', 'diff'),
      tGrassN: mk('grass', 'nor'),
      tSoilN: mk('soil', 'nor'),
      tRockN: mk('rock', 'nor'),
      tScreeN: mk('scree', 'nor'),
    };
  }

  /**
   * Phase 01 — shared terrain material: four photographic layers
   * (grass / soil / rock / scree) blended per-pixel by the baked
   * aSplat weights (terrainSplatWeights), macro albedo at ~12 m tiles
   * in world space, detail normals at ~3.3 m, plus a ZY-plane sample
   * for rock on steep faces so cliffs don't vertically stretch.
   * Vertex colors still multiply over everything (zone tints: site,
   * forest shade, wet bands, corridor). Replaces the M02–M12
   * single-texture approach; geometry and geography unchanged.
   */
  private createTerrainMaterial(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: new THREE.Color(1.14, 1.1, 1.0),
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.4,
    });
    mat.onBeforeCompile = (shader) => {
      this.terrainUniforms ??= this.makeTerrainUniforms();
      Object.assign(shader.uniforms, this.terrainUniforms);
      shader.vertexShader =
        'attribute vec4 aSplat;\nvarying vec4 vSplat;\nvarying vec3 vWorldPosT;\nvarying vec3 vWorldNormalT;\n' +
        shader.vertexShader
          .replace(
            '#include <defaultnormal_vertex>',
            '#include <defaultnormal_vertex>\n vWorldNormalT = normalize(mat3(modelMatrix) * objectNormal);',
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vSplat = aSplat;
            vWorldPosT = (modelMatrix * vec4(position, 1.0)).xyz;`,
          );
      shader.fragmentShader =
        'uniform sampler2D tGrassD;\nuniform sampler2D tSoilD;\nuniform sampler2D tRockD;\nuniform sampler2D tScreeD;\nuniform sampler2D tGrassN;\nuniform sampler2D tSoilN;\nuniform sampler2D tRockN;\nuniform sampler2D tScreeN;\nvarying vec4 vSplat;\nvarying vec3 vWorldPosT;\nvarying vec3 vWorldNormalT;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            {
              vec2 uvA = vWorldPosT.xz * 0.085;
              float steepR = smoothstep(0.35, 0.75, 1.0 - clamp(vWorldNormalT.y, 0.0, 1.0));
              vec3 rockAlb = mix(
                texture2D(tRockD, uvA).rgb,
                texture2D(tRockD, vec2(vWorldPosT.z, vWorldPosT.y) * 0.085).rgb,
                steepR);
              diffuseColor.rgb *= texture2D(tGrassD, uvA).rgb * vSplat.x
                + texture2D(tSoilD, uvA).rgb * vSplat.y
                + rockAlb * vSplat.z
                + texture2D(tScreeD, uvA).rgb * vSplat.w;
            }`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            {
              float steepC = 1.0 - clamp(vWorldNormalT.y, 0.0, 1.0);
              diffuseColor.rgb *= mix(1.0, 0.62, smoothstep(0.3, 0.65, steepC));
            }`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            roughnessFactor = clamp(dot(vSplat, vec4(0.95, 0.92, 0.88, 0.96)), 0.05, 1.0);`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
            {
              vec3 wN = normalize(vWorldNormalT);
              vec3 wT0 = normalize(dFdx(vWorldPosT) + vec3(0.0001, 0.0, 0.0));
              vec3 wB0 = cross(wN, wT0);
              float bl = length(wB0);
              vec3 wB = bl > 0.0001 ? wB0 / bl : normalize(cross(wN, vec3(0.0, 0.0, 1.0)));
              vec3 wT = normalize(cross(wB, wN));
              vec2 uvN = vWorldPosT.xz * 0.3;
              vec3 tn = (texture2D(tGrassN, uvN).rgb * 2.0 - 1.0) * vSplat.x
                + (texture2D(tSoilN, uvN).rgb * 2.0 - 1.0) * vSplat.y
                + (texture2D(tRockN, uvN).rgb * 2.0 - 1.0) * vSplat.z
                + (texture2D(tScreeN, uvN).rgb * 2.0 - 1.0) * vSplat.w;
              vec3 wn = normalize(wT * tn.x + wB * tn.y + wN * tn.z);
              float fN = smoothstep(0.22, 0.55, 1.0 - clamp(vWorldNormalT.y, 0.0, 1.0));
              wn = normalize(mix(wn, wN, fN * 0.85));
              normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
            }`,
          );
    };
    return mat;
  }

  private buildTerrain() {
    const size = 1700;
    const seg = this.isMobile ? 160 : 220;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const splats = new Float32Array(pos.count * 4);
    const cGrass = new THREE.Color('#57683c');
    const cLush = new THREE.Color('#44592b');
    const cDry = new THREE.Color('#877a56');
    const cEarth = new THREE.Color('#8a7c64');
    const cWet = new THREE.Color('#5c5546');
    const cRock = new THREE.Color('#8f8d81');
    const cForest = new THREE.Color('#354722');
    const cSite = new THREE.Color('#b3ab9c');
    const c = new THREE.Color();
    const CENTER_Z = -560;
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
      c.lerp(cRock, clamp01((slope - 0.3) * 1.6) * 0.85);
      if (wz < -14) {
        const rd = Math.abs(wx - riverCenterX(wz));
        c.lerp(cWet, smooth((riverHalfWidthAt(wz) + 3.2 - rd) / 5) * 0.8);
      }
      const lake = valleyLakeBandAt(wz);
      if (lake > 0) c.lerp(cLush, lake * 0.35);
      if (wz < -330) {
        const gateDist = Math.abs(wx - VALLEY.forestGateX);
        c.lerp(cForest, (1 - smooth((gateDist - 6) / 42)) * 0.45 * smooth((-wz - 330) / 60));
      }
      // M07: deep litter shade gathers on the forest floor.
      const forestShade = smooth((-wz - 430) / 70);
      if (forestShade > 0) c.lerp(cForest, forestShade * 0.42);
      // M08: wet band along the great-water shoreline.
      if (wz < -720) {
        const gl = greatWaterLevelAt(wz);
        c.lerp(cWet, smooth((gl + 2.2 - h) / 2.2) * 0.7);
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
      const sw = terrainSplatWeights(wx, wz);
      splats[i * 4] = sw.grass;
      splats[i * 4 + 1] = sw.soil;
      splats[i * 4 + 2] = sw.rock;
      splats[i * 4 + 3] = sw.scree;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splats, 4));
    const mat = this.createTerrainMaterial();
    const terrain = new THREE.Mesh(geo, mat);
    terrain.position.set(0, 0, CENTER_Z);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildRiver() {
    // M06: the ribbon follows the water-level profile and widens into
    // the lake basin (riverHalfWidthAt), running the full valley length
    // to the forest gate. Edges tuck below the carved banks.
    const fractions = [-1, -0.55, 0, 0.55, 1];
    const positions: number[] = [];
    const indices: number[] = [];
    let row = 0;
    for (let z = -22; z >= -795; z -= 3) {
      const cx = riverCenterX(z);
      const wy = waterYAt(z);
      const half = riverHalfWidthAt(z);
      for (const f of fractions) {
        const af = Math.abs(f);
        const edge = af >= 0.99 ? -0.16 : af > 0.6 ? -0.05 : 0;
        positions.push(cx + f * half, wy + edge, z);
      }
      if (row > 0) {
        const a = (row - 1) * fractions.length;
        const b = row * fractions.length;
        for (let k = 0; k < fractions.length - 1; k++) {
          indices.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1);
        }
      }
      row++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2c4a44'),
      roughness: 0.06,
      metalness: 0,
      envMapIntensity: 1.7,
      transparent: true,
      opacity: 0.95,
    });
    const water = new THREE.Mesh(geo, mat);
    water.receiveShadow = true;
    this.scene.add(water);
  }

  /**
   * M08 — the great water body: a vast physical water surface (vertex
   * swell + procedural normal perturbation injected into a
   * MeshPhysicalMaterial — no planar reflector, so cost stays flat)
   * with depth-graded colour (pale shore shallows → deep teal) baked
   * from the analytic terrain. One draw call for the whole basin.
   */
  private buildGreatWater() {
    const X0 = -320;
    const X1 = 640;
    const Z0 = -740;
    const Z1 = -1500;
    const SEG_X = 84;
    const SEG_Z = 84;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cShallow = new THREE.Color('#6d9a7d');
    const cMid = new THREE.Color('#2a5249');
    const cDeep = new THREE.Color('#183b36');
    const c = new THREE.Color();
    for (let iz = 0; iz <= SEG_Z; iz++) {
      const z = Z0 + ((Z1 - Z0) * iz) / SEG_Z;
      const level = greatWaterLevelAt(z);
      for (let ix = 0; ix <= SEG_X; ix++) {
        const x = X0 + ((X1 - X0) * ix) / SEG_X;
        positions.push(x, level, z);
        const depth = level - terrainHeightAt(x, z);
        const t = smooth(depth / 7);
        if (t < 0.55) c.lerpColors(cShallow, cMid, t / 0.55);
        else c.lerpColors(cMid, cDeep, (t - 0.55) / 0.45);
        colors.push(c.r, c.g, c.b);
      }
    }
    for (let iz = 0; iz < SEG_Z; iz++) {
      for (let ix = 0; ix < SEG_X; ix++) {
        const a = iz * (SEG_X + 1) + ix;
        const b = (iz + 1) * (SEG_X + 1) + ix;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.1,
      metalness: 0,
      envMapIntensity: 1.5,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterTime;
      shader.vertexShader =
        'uniform float uTime;\nvarying vec3 vWorldPos;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float ph1 = dot(position.xz, vec2(0.055, 0.021)) + uTime * 0.55;
          float ph2 = dot(position.xz, vec2(-0.038, 0.064)) + uTime * 0.42;
          float ph3 = dot(position.xz, vec2(0.19, -0.13)) + uTime * 0.9;
          transformed.y += sin(ph1) * 0.055 + sin(ph2) * 0.045 + sin(ph3) * 0.018;
        }`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
      shader.fragmentShader =
        'uniform float uTime;\nvarying vec3 vWorldPos;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec2 wp = vWorldPos.xz;
          float tt = uTime;
          float g1 = cos(dot(wp, vec2(0.055, 0.021)) + tt * 0.55);
          float g2 = cos(dot(wp, vec2(-0.038, 0.064)) + tt * 0.42);
          float g3 = cos(dot(wp, vec2(0.19, -0.13)) + tt * 0.9);
          float g4 = cos(dot(wp, vec2(0.85, 0.62)) + tt * 1.7);
          vec2 grad = vec2(0.055, 0.021) * (0.055 * g1)
            + vec2(-0.038, 0.064) * (0.045 * g2)
            + vec2(0.19, -0.13) * (0.018 * g3)
            + vec2(0.85, 0.62) * (0.004 * g4);
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          nW = normalize(nW + vec3(-grad.x, 0.0, -grad.y) * 34.0);
          normal = transformDirection(nW, viewMatrix);
        }`,
      );
    };
    const water = new THREE.Mesh(geo, mat);
    water.name = 'great-water';
    water.receiveShadow = true;
    water.frustumCulled = false;
    this.scene.add(water);
  }

  /**
   * M09 — the Heights massif terrain: a modular second terrain strip
   * (z −1380…−2800) sampling the same analytic heightfield as the main
   * plane, tucked 0.35 m under it at the south seam so the join is
   * invisible. Alpine vertex palette: scrub → dry turf near the trail,
   * exposed rock on the steeps, scree and pale stone at altitude.
   * Shares the streamed photographic ground maps with the main terrain.
   */
  private buildHeightsTerrain() {
    const CX = 100;
    const CZ = -2205;
    const W = 1600;
    const L = 1650;
    const segX = this.isMobile ? 110 : 150;
    const segZ = this.isMobile ? 115 : 155;
    const geo = new THREE.PlaneGeometry(W, L, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const splats = new Float32Array(pos.count * 4);
    const cScrub = new THREE.Color('#55663a');
    const cDry = new THREE.Color('#7d7454');
    const cRock = new THREE.Color('#8a887c');
    const cScree = new THREE.Color('#9c9788');
    const cPale = new THREE.Color('#aca99c');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + CX;
      const wz = pos.getZ(i) + CZ;
      const h = terrainHeightAt(wx, wz);
      const tuck = 0.35 * (1 - smooth((-wz - 1380) / 140));
      pos.setY(i, h - tuck);
      const n = 0.5 + 0.5 * vnoise(wx * 0.02 + 5.2, wz * 0.02 - 8.8);
      const n3 = 0.5 + 0.5 * vnoise(wx * 0.008 - 3.3, wz * 0.008 + 6.1);
      c.lerpColors(cScrub, cDry, clamp01(n * 0.65 + n3 * 0.4));
      const slope =
        Math.abs(terrainHeightAt(wx + 1.5, wz) - h) + Math.abs(terrainHeightAt(wx, wz + 1.5) - h);
      c.lerp(cRock, clamp01((slope - 0.35) * 1.4) * 0.85);
      c.lerp(cScree, smooth((h - 115) / 65) * 0.7);
      c.lerp(cPale, smooth((h - 185) / 70) * 0.5);
      // Worn dry turf along the switchback corridor.
      const pd = Math.abs(wx - pathCenterX(wz));
      if (wz < -1300) c.lerp(cDry, (1 - smooth((pd - 6) / 38)) * 0.45);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
      const sw = terrainSplatWeights(wx, wz);
      splats[i * 4] = sw.grass;
      splats[i * 4 + 1] = sw.soil;
      splats[i * 4 + 2] = sw.rock;
      splats[i * 4 + 3] = sw.scree;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splats, 4));
    const mat = this.createTerrainMaterial();
    const strip = new THREE.Mesh(geo, mat);
    strip.name = 'heights-terrain';
    strip.position.set(CX, 0, CZ);
    strip.receiveShadow = true;
    this.scene.add(strip);
  }

  /**
   * M09 — the Sky Stair: the journey's second monumental landmark,
   * deliberately unlike the porcelain portal. A colossal stone stair
   * carved up the eastern shoulder of the massif in four long flights
   * with broad landings, ending in a summit terrace edged by a low
   * parapet and one towering weathered fin. Every flight is grounded
   * on the analytic terrain, so the construction reads as grown from
   * the geology rather than placed on it.
   */
  private buildSkyStair() {
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#8d867a',
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.25,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#7a7368',
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.22,
    });
    const group = new THREE.Group();
    group.name = 'sky-stair';
    const pts: [number, number][] = [
      [178, -1655],
      [215, -1760],
      [255, -1870],
      [285, -1965],
      [300, -2030],
    ];
    const deckY = pts.map(([x, z]) => terrainHeightAt(x, z) + 1.4);
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      ry = 0,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    // Plinth at the stair foot.
    addBox(26, 4, 20, pts[0][0], deckY[0] - 2, pts[0][1], wallMat);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const my = (deckY[i] + deckY[i + 1]) / 2;
      const yaw = Math.atan2(bx - ax, bz - az);
      // Massive under-structure, then the walking deck set into it.
      const under = addBox(19, 5, len + 6, mx, my - 2.6, mz, wallMat, yaw);
      under.lookAt(bx, deckY[i + 1], bz);
      const deck = addBox(16, 1.6, len + 6, mx, my - 0.7, mz, deckMat, yaw);
      deck.lookAt(bx, deckY[i + 1], bz);
      if (i > 0) {
        addBox(21, 3, 15, ax, deckY[i] - 1.4, az, wallMat, yaw);
      }
    }
    // Summit terrace with parapet and the great fin.
    const [ex, ez] = pts[pts.length - 1];
    const [px, pz] = pts[pts.length - 2];
    const terraceYaw = Math.atan2(ex - px, ez - pz);
    const terrace = new THREE.Group();
    terrace.position.set(ex, deckY[deckY.length - 1], ez);
    terrace.rotation.y = terraceYaw;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(66, 5, 46), wallMat);
    slab.position.y = -1.8;
    slab.castShadow = true;
    slab.receiveShadow = true;
    terrace.add(slab);
    const top = new THREE.Mesh(new THREE.BoxGeometry(60, 1.4, 40), deckMat);
    top.position.y = 0.9;
    top.castShadow = true;
    top.receiveShadow = true;
    terrace.add(top);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(9, 48, 15), wallMat);
    fin.position.set(16, 22, -14);
    fin.rotation.z = 0.045;
    fin.castShadow = true;
    fin.receiveShadow = true;
    terrace.add(fin);
    const stub = new THREE.Mesh(new THREE.BoxGeometry(7, 19, 11), wallMat);
    stub.position.set(-21, 8.5, -11);
    stub.rotation.z = -0.09;
    stub.rotation.x = 0.05;
    stub.castShadow = true;
    stub.receiveShadow = true;
    terrace.add(stub);
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(7, 2.4, 2.6), deckMat);
      p.position.set(-28 + i * 14, 2.6, 20.5);
      p.castShadow = true;
      p.receiveShadow = true;
      terrace.add(p);
    }
    group.add(terrace);
    this.scene.add(group);
  }

  /**
   * M10 — the Destination terrace: a calm stone amphitheatre pressed
   * into the high shelf beyond the pass. An elliptical platform, a
   * long low runway plinth, paired threshold slabs where the trail
   * arrives, and an arc of thirteen tall limestone fins framing the
   * northern vista — architecture that holds the view still while the
   * fashion editorial (DOM) takes the foreground. Deliberately unlike
   * both the porcelain portal and the Sky Stair: horizontal, open,
   * and quiet.
   */
  private buildDestinationTerrace() {
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#b3a98f',
      roughness: 0.85,
      metalness: 0,
      envMapIntensity: 0.3,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#8a7d68',
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.24,
    });
    const group = new THREE.Group();
    group.name = 'destination-terrace';
    const CX = 140;
    const CZ = -2620;
    const baseY = terrainHeightAt(CX, CZ);
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      ry = 0,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    // Elliptical stone platform the trail arrives upon, on a broad
    // lower step so the terrace edge reads as deliberate construction.
    const stepRing = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.03, 1.5, 56), wallMat);
    stepRing.scale.set(152, 1, 114);
    stepRing.position.set(CX, baseY - 0.55, CZ);
    stepRing.castShadow = true;
    stepRing.receiveShadow = true;
    group.add(stepRing);
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.05, 3.2, 56), deckMat);
    platform.scale.set(138, 1, 100);
    platform.position.set(CX, baseY + 0.1, CZ);
    platform.castShadow = true;
    platform.receiveShadow = true;
    group.add(platform);
    const deckY = baseY + 1.7;
    // The runway plinth: a long, low stage aligned with the arrival.
    addBox(12, 1.1, 74, CX, deckY + 0.55, CZ - 18, wallMat, 0.05);
    // Threshold slab pair where the trail enters the shelf.
    for (const sx of [-1, 1]) {
      const x = CX + sx * 34;
      const z = CZ + 104;
      addBox(4.5, 22, 9, x, terrainHeightAt(x, z) + 9.4, z, wallMat, sx * 0.1);
    }
    // Colonnade arc of tall fins framing the northern vista (gap at south).
    const FIN_COUNT = 12;
    for (let i = 0; i < FIN_COUNT; i++) {
      // Offset half a step so openings sit due north (the vista) and
      // due south (the trail's arrival) — fins never block the view.
      const a = (-154 + (308 * i) / (FIN_COUNT - 1)) * (Math.PI / 180);
      const x = CX + 118 * Math.sin(a);
      const z = CZ - 118 * Math.cos(a);
      const gy = terrainHeightAt(x, z);
      addBox(4.6, 30, 7, x, gy + 13.4, z, wallMat, -a);
    }
    // Low stone seating along the inner east/west arc.
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = sx * (58 + i * 26) * (Math.PI / 180);
        const x = CX + 96 * Math.sin(a);
        const z = CZ - 96 * Math.cos(a);
        addBox(16, 1.1, 3.4, x, terrainHeightAt(x, z) + 0.9, z, deckMat, -a + Math.PI / 2);
      }
    }
    this.scene.add(group);
  }

  /**
   * The valley trail: a quiet mineral-earth path on the river/lake east
   * bank, curving into the forest gate — the visual thread that ties the
   * portal exit to the valley destination (and, later, the garment
   * discoveries along the route; no objects are placed on it in M06).
   */
  private buildValleyPath() {
    const fractions = [-1, -0.5, 0, 0.5, 1];
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cEdge = new THREE.Color('#8f866d');
    const cMid = new THREE.Color('#a79a7d');
    const c = new THREE.Color();
    let row = 0;
    for (let z = -16; z >= -2660; z -= 3.2) {
      const cx = pathCenterX(z);
      const half = 1.35 + 0.55 * valleyLakeBandAt(z) + 0.3 * smooth((-z - 300) / 120) + 0.45 * smooth((-z - 760) / 150);
      for (const f of fractions) {
        const x = cx + f * half;
        const y = terrainHeightAt(x, z) + 0.07 + (Math.abs(f) < 0.6 ? 0.05 : 0);
        positions.push(x, y, z);
        const n = 0.5 + 0.5 * vnoise(x * 0.08 + 2.2, z * 0.08 - 6.1);
        c.lerpColors(cEdge, cMid, (1 - Math.abs(f)) * (0.75 + 0.25 * n));
        colors.push(c.r, c.g, c.b);
      }
      if (row > 0) {
        const a = (row - 1) * fractions.length;
        const b = row * fractions.length;
        for (let k = 0; k < fractions.length - 1; k++) {
          indices.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1);
        }
      }
      row++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.15,
      transparent: true,
      opacity: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
    });
    const path = new THREE.Mesh(geo, mat);
    path.name = 'valley-trail';
    path.receiveShadow = true;
    path.renderOrder = 1;
    this.scene.add(path);
  }

  /**
   * Layered distant ridges beyond the headwall (M06): three faceted
   * massif layers with the forest-gate notch carved through each, so the
   * valley's destination reads through successive depth planes. Pure
   * geometry + vertex colour — no new assets, negligible cost.
   */
  private buildDistantRidges() {
    const layers = [
      { z: -3250, depth: 110, base: 150, amp: 52, seed: 7, gate: 0.38, low: '#243a2b', mid: '#55664a', high: '#87967a' },
      { z: -3550, depth: 130, base: 188, amp: 70, seed: 23, gate: 0.55, low: '#2c4232', mid: '#626f52', high: '#94a184' },
      { z: -3900, depth: 160, base: 228, amp: 92, seed: 41, gate: 0.72, low: '#36483a', mid: '#6d7a60', high: '#9fa98e' },
    ];
    const SEG = 110;
    const X0 = -680;
    const X1 = 680;
    for (const layer of layers) {
      const cLow = new THREE.Color(layer.low);
      const cMid = new THREE.Color(layer.mid);
      const cHigh = new THREE.Color(layer.high);
      const c = new THREE.Color();
      const heightAt = (x: number) => {
        const n1 = vnoise(x * 0.0045 + layer.seed, layer.seed * 1.7);
        const n2 = vnoise(x * 0.013 - layer.seed, layer.seed * 0.3);
        let h = layer.base + layer.amp * (0.55 + 0.28 * n1 + 0.17 * n2);
        const gateFactor = layer.gate + (1 - layer.gate) * smooth((Math.abs(x - 140) - 30) / 110);
        return Math.max(6, h * gateFactor);
      };
      // Rows: south skirt, south crest, mid shoulder, north crest, north skirt.
      const positions: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= SEG; i++) {
        const x = X0 + ((X1 - X0) * i) / SEG;
        const h = heightAt(x);
        const rows: [number, number][] = [
          [-14, layer.z],
          [h, layer.z],
          [h * 0.78 + (vnoise(x * 0.02 + layer.seed, layer.seed) * 2), layer.z - layer.depth * 0.48],
          [h * 0.58, layer.z - layer.depth],
          [-14, layer.z - layer.depth],
        ];
        for (const [ry, rz] of rows) {
          positions.push(x, ry, rz);
          const t = clamp01((ry + 14) / (h + 14));
          if (t < 0.55) c.lerpColors(cLow, cMid, t / 0.55);
          else c.lerpColors(cMid, cHigh, (t - 0.55) / 0.45);
          const shade = 0.92 + 0.16 * (0.5 + 0.5 * vnoise(x * 0.02 + layer.seed * 3.1, rz * 0.02 - layer.seed));
          colors.push(c.r * shade, c.g * shade, c.b * shade);
        }
        if (i > 0) {
          const a = (i - 1) * 5;
          const b = i * 5;
          for (let r = 0; r < 4; r++) {
            indices.push(a + r, b + r, a + r + 1, b + r, b + r + 1, a + r + 1);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        metalness: 0,
        envMapIntensity: 0.25,
        flatShading: true,
      });
      const ridge = new THREE.Mesh(geo, mat);
      ridge.name = 'distant-ridge';
      ridge.frustumCulled = false;
      this.scene.add(ridge);
    }
  }

  /**
   * M07 — fallen timber and root flares: the forest's detritus layer.
   * A handful of hand-placed moss-dark logs and buttress mounds at the
   * ancient-tree bases; deliberately sparse (nature, not decoration).
   */
  private buildForestTimber() {
    const bark = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#66543f'),
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.2,
      flatShading: true,
    });
    const logs: [number, number, number, number][] = [
      // [z, offset from trail centre, length, yaw]
      [-470, -8, 7, 1.9],
      [-518, 6.5, 9, 0.7],
      [-572, -7.5, 11, 2.4],
      [-646, 5.5, 8, 1.3],
      [-704, -6.5, 10, 2.9],
      [-735, 9, 8, 0.4],
    ];
    for (const [z, off, len, rotY] of logs) {
      const x = pathCenterX(z) + off;
      const r = 0.22 + len * 0.012;
      const geo = new THREE.CylinderGeometry(r * 0.72, r, len, 10, 1);
      geo.rotateZ(Math.PI / 2);
      const log = new THREE.Mesh(geo, bark);
      log.name = 'fallen-timber';
      log.position.set(x, terrainHeightAt(x, z) + r * 0.55, z);
      log.rotation.y = rotY;
      log.castShadow = true;
      log.receiveShadow = true;
      this.scene.add(log);
    }
    const flareGeo = new THREE.ConeGeometry(1.7, 0.8, 9);
    const flares: [number, number][] = [
      [-578, -13],
      [-592, 12],
      [-610, -11],
      [-668, -12],
    ];
    for (const [z, off] of flares) {
      const x = pathCenterX(z) + off;
      const flare = new THREE.Mesh(flareGeo, bark);
      flare.name = 'root-flare';
      flare.position.set(x, terrainHeightAt(x, z) + 0.18, z);
      flare.scale.set(1.3, 0.5, 1.3);
      flare.rotation.y = off * 1.7;
      flare.castShadow = true;
      flare.receiveShadow = true;
      this.scene.add(flare);
    }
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
            t.repeat.set(0.018, 0.018);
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
      normalScale: new THREE.Vector2(0.12, 0.12),
      clearcoat: 0.18,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.55,
      vertexColors: true,
    });
    return mat;
  }

  private buildPortal() {
    const portal = new THREE.Group();
    portal.position.set(0, SITE_H, 0);
    this.portalInv
      .compose(
        new THREE.Vector3(0, SITE_H, 0),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PORTAL.rotY),
        new THREE.Vector3(1, 1, 1),
      )
      .invert();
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
    // M07 ancients: oversized ring trees flanking the route through the
    // grove and the narrow passage — the forest's scale identity.
    anchors.push(
      { x: pathCenterX(-578) - 13, z: -578, rotY: 1.2, scale: 3.6, species: 2 },
      { x: pathCenterX(-592) + 12, z: -592, rotY: 4.0, scale: 3.3, species: 1 },
      { x: pathCenterX(-610) - 11, z: -610, rotY: 2.6, scale: 3.9, species: 2 },
      { x: pathCenterX(-655) + 13, z: -655, rotY: 5.3, scale: 3.4, species: 2 },
      { x: pathCenterX(-668) - 12, z: -668, rotY: 0.6, scale: 3.1, species: 1 },
      { x: pathCenterX(-715) - 15, z: -715, rotY: 3.1, scale: 3.0, species: 2 },
      { x: pathCenterX(-725) + 16, z: -725, rotY: 1.8, scale: 2.8, species: 1 },
      // M12 sentinels: giants the gate→grove approach actually sees
      // ahead on the sightline (frame 07 was a bare gully — the grove
      // heroes all sat abeam the camera, outside its frustum).
      { x: pathCenterX(-485) - 11, z: -485, rotY: 0.7, scale: 3.1, species: 2 },
      { x: pathCenterX(-512) + 12, z: -512, rotY: 3.4, scale: 2.9, species: 1 },
      { x: pathCenterX(-548) - 12, z: -548, rotY: 5.1, scale: 3.4, species: 2 },
    );
    const centers: [number, number][] = [
      [24, 48], [-26, 40], [34, 8], [-32, -6], [40, -40], [-38, -52],
      [-24, -70], [26, -95], [-30, -130], [20, -150], [-16, -185], [30, -175],
      // M02 riverbank lines so the first reveal reads as a wooded valley.
      [-14, -42], [18, -58], [-20, -88], [14, -118], [-12, -152],
      // M06: lake-shore groves, spur-base stands and the darkening
      // tree mass that frames the forest gate (threshold, not the
      // unwbuilt Forest region itself).
      [-30, -228], [22, -258], [-26, -292], [16, -322], [-20, -352],
      [42, -382], [14, -402], [-28, -388], [52, -420],
      // M07: gate stands, deep-forest groves and the dark tree mass
      // framing the high clearing (canopy silhouettes, not a grid).
      [-6, -465], [62, -475],
      [pathCenterX(-520) - 20, -520], [pathCenterX(-560) + 22, -560],
      [pathCenterX(-490) - 16, -490], [pathCenterX(-530) + 17, -530],
      [pathCenterX(-600) - 19, -600], [pathCenterX(-660) + 18, -660],
      [pathCenterX(-630) - 24, -630], [pathCenterX(-690) + 22, -690],
      [pathCenterX(-730) - 26, -730], [pathCenterX(-700) + 30, -700],
      // M08: island stands, far-shore masses across the water, and
      // sparse shoreline trees along the promontory route.
      [10, -1015], [230, -1130], [150, -905], [-60, -1250], [260, -1280], [120, -1350],
      [pathCenterX(-850) + 20, -850], [pathCenterX(-1000) - 22, -1000], [pathCenterX(-1150) + 24, -1150],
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
        // Keep the trail corridor clear so the route reads as a path.
        if (z < -30 && Math.abs(x - pathCenterX(z)) < 5) continue;
        // M07 clearings: the grove ring and the high overlook stay open
        // near the route (ancient heroes above punctuate their edges).
        if (z > -625 && z < -568 && Math.abs(x - pathCenterX(z)) < 11) continue;
        if (z < -692 && Math.abs(x - pathCenterX(z)) < 10) continue;
        if (z < -1175 && Math.abs(x - pathCenterX(z)) < 10) continue;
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
      const zone = rand();
      if (zone < 0.3 && anchors.length) {
        const a = anchors[Math.floor(rand() * anchors.length)];
        gx = a.x + (rand() + rand() - 1) * 8;
        gz = a.z + (rand() + rand() - 1) * 8;
      } else if (zone < 0.55) {
        // Riparian fringe along river and lake shores.
        gz = -28 - rand() * 380;
        gx = riverCenterX(gz) + (rand() < 0.5 ? -1 : 1) * (riverHalfWidthAt(gz) + 1.5 + rand() * 9);
      } else if (zone < 0.72) {
        // Valley-floor meadows.
        gx = (rand() < 0.5 ? -1 : 1) * (7 + Math.pow(rand(), 1.3) * 52);
        gz = -35 - rand() * 355;
      } else if (zone < 0.85) {
        // M07 forest understory along the route (shade-tinted below).
        gz = -445 - rand() * 285;
        gx = pathCenterX(gz) + (rand() + rand() - 1) * 17;
      } else if (zone < 0.94) {
        // M08 shoreline turf along the great-water route.
        gz = -745 - rand() * 500;
        gx = pathCenterX(gz) + (rand() + rand() - 1) * 15;
      } else if (zone < 0.995) {
        // M09 sparse alpine turf along the switchback trail.
        gz = -1330 - rand() * 720;
        gx = pathCenterX(gz) + (rand() + rand() - 1) * 13;
      } else {
        // Dry lower slopes.
        gx = (rand() < 0.5 ? -1 : 1) * (34 + rand() * 42);
        gz = -60 - rand() * 330;
      }
      if (Math.hypot(gx, gz) < 24) continue;
      if (gz < -14 && Math.abs(gx - riverCenterX(gz)) < riverHalfWidthAt(gz) + 1.2) continue;
      if (gz < -30 && Math.abs(gx - pathCenterX(gz)) < 2) continue;
      if (gz < -730 && terrainHeightAt(gx, gz) < greatWaterLevelAt(gz) + 0.4) continue;
      if (this.slopeRise(gx, gz) > 3.4) continue;
      const scale = 1.05 + rand() * 1.15;
      const source = sources[placed % sources.length];
      const list = bySource.get(source) ?? [];
      const shade = gz < -440 ? 0.68 + rand() * 0.14 : 1;
      const alpine = gz < -1300;
      list.push({
        placement: { x: gx, y: terrainHeightAt(gx, gz) - 0.03 * scale, z: gz, rotY: rand() * Math.PI * 2, scale },
        tint: alpine
          ? new THREE.Color(0.88 + rand() * 0.16, 0.82 + rand() * 0.14, 0.58 + rand() * 0.14)
          : new THREE.Color((0.84 + rand() * 0.2) * shade, (0.9 + rand() * 0.18) * (gz < -440 ? 0.82 : 1), (0.76 + rand() * 0.2) * shade),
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
      let cx: number;
      let cz: number;
      let scaleMul = 1;
      const zone = rand();
      if (zone < 0.3) {
        // Lake shores.
        cz = -170 - rand() * 110;
        cx = riverCenterX(cz) + (rand() < 0.5 ? -1 : 1) * (riverHalfWidthAt(cz) + 2.5 + rand() * 7);
      } else if (zone < 0.48) {
        // Headwall meadow around the forest gate.
        cz = -300 - rand() * 120;
        cx = VALLEY.forestGateX + (rand() - 0.5) * 70;
      } else if (zone < 0.7) {
        // M07 forest route edges — smaller, shade-dulled clusters.
        cz = -450 - rand() * 270;
        cx = pathCenterX(cz) + (rand() < 0.5 ? -1 : 1) * (3.5 + rand() * 6);
        scaleMul = 0.72;
      } else if (zone < 0.87) {
        // M08 great-water shoreline clusters.
        cz = -750 - rand() * 480;
        cx = pathCenterX(cz) + (rand() < 0.5 ? -1 : 1) * (3.5 + rand() * 6);
        scaleMul = 0.85;
      } else {
        cx = (rand() < 0.5 ? -1 : 1) * (17 + Math.pow(rand(), 1.3) * 46);
        cz = 55 - rand() * 330;
      }
      for (let i = 0; i < 3; i++) {
        const gx = cx + (rand() - 0.5) * 3.6;
        const gz = cz + (rand() - 0.5) * 3.6;
        if (Math.hypot(gx, gz) < 24) continue;
        if (gz < -14 && Math.abs(gx - riverCenterX(gz)) < riverHalfWidthAt(gz) + 2) continue;
        if (gz < -30 && Math.abs(gx - pathCenterX(gz)) < 2.5) continue;
        if (gz < -730 && terrainHeightAt(gx, gz) < greatWaterLevelAt(gz) + 0.4) continue;
        // M05: was 4.5–9× — giant magenta blooms at frame edges in the
        // captures. 2.2–3.5× reads as flowering groundcover instead
        // (M07 forest clusters scaled down further via scaleMul).
        const scale = (2.2 + rand() * 1.3) * scaleMul;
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
      // M06: large outcrops grounding lake shore, spur bases and gate.
      { x: 26, z: -205, scale: 2.2 },
      { x: -25, z: -224, scale: 2.6 },
      { x: 38, z: -300, scale: 2.8 },
      { x: -36, z: -332, scale: 3.0 },
      { x: 17, z: -392, scale: 2.2 },
      { x: 53, z: -418, scale: 2.6 },
      // M07: grove/passage/clearing outcrops.
      { x: pathCenterX(-612) - 7, z: -612, scale: 1.9 },
      { x: pathCenterX(-648) + 8, z: -648, scale: 2.3 },
      { x: pathCenterX(-700) - 9, z: -700, scale: 2.0 },
      { x: pathCenterX(-730) + 10, z: -730, scale: 1.7 },
      // M08: shoreline and island outcrops.
      { x: pathCenterX(-880) - 6, z: -880, scale: 2.0 },
      { x: pathCenterX(-1040) + 7, z: -1040, scale: 2.6 },
      { x: pathCenterX(-1160) - 8, z: -1160, scale: 2.4 },
      { x: 24, z: -1008, scale: 1.6 },
      { x: 238, z: -1118, scale: 2.0 },
    ];
    for (const hp of handPlaced) {
      const rock = sources[Math.floor(rand() * sources.length)].clone();
      rock.name = 'rock-moss-set-02';
      rock.frustumCulled = true;
      placeObjectOnGround(
        rock,
        { x: hp.x, z: hp.z, rotY: rand() * Math.PI * 2, scale: hp.scale, bury: 0.12 + hp.scale * 0.07 },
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
      let bigScale = false;
      const zone = rand();
      if (zone < 0.36) {
        // Lake shore rocks.
        z = -175 - rand() * 95;
        x = riverCenterX(z) + (rand() < 0.5 ? -1 : 1) * (riverHalfWidthAt(z) + 1 + rand() * 5);
      } else if (zone < 0.56) {
        // Spur bases and the gate — larger outcrop scale.
        const spots: [number, number][] = [[38, -300], [-36, -332], [17, -392], [53, -418], [-30, -160], [34, -240]];
        const sp = spots[Math.floor(rand() * spots.length)];
        x = sp[0] + (rand() - 0.5) * 16;
        z = sp[1] + (rand() - 0.5) * 16;
        bigScale = true;
      } else if (zone < 0.72) {
        // M07 forest floor outcrops near the route.
        z = -450 - rand() * 270;
        x = pathCenterX(z) + (rand() < 0.5 ? -1 : 1) * (4 + rand() * 10);
        bigScale = true;
      } else if (zone < 0.88) {
        // M08 great-water shoreline outcrops.
        z = -750 - rand() * 480;
        x = pathCenterX(z) + (rand() < 0.5 ? -1 : 1) * (3 + rand() * 9);
        bigScale = true;
      } else if (zone < 0.96) {
        // M09 heights outcrops along the switchbacks.
        z = -1330 - rand() * 720;
        x = pathCenterX(z) + (rand() < 0.5 ? -1 : 1) * (3 + rand() * 11);
        bigScale = true;
      } else {
        x = (rand() < 0.5 ? -1 : 1) * (15 + rand() * 55);
        z = 50 - rand() * 380;
      }
      if (Math.hypot(x, z) < 25) continue;
      if (z < -30 && Math.abs(x - pathCenterX(z)) < 5.5) continue;
      if (z < -730 && terrainHeightAt(x, z) < greatWaterLevelAt(z) - 1.2) continue;
      if (this.slopeRise(x, z) > 5.2) continue;
      if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 36)) continue;
      placed.push({ x, z });
      const scale = bigScale ? 1.4 + rand() * 1.4 : 0.5 + rand() * 0.85;
      const source = sources[Math.floor(rand() * sources.length)];
      const rock = source.clone();
      rock.name = 'rock-moss-set-02';
      rock.frustumCulled = true;
      placeObjectOnGround(
        rock,
        { x, z, rotY: rand() * Math.PI * 2, scale, bury: (bigScale ? 0.3 : 0.12) + scale * (bigScale ? 0.16 : 0.07) },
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
    // Six chapters on one scroll with their M01–M10 absolute pacing
    // preserved. Each chapter starts at the previous chapter's final key.
    let curves: CameraKeys;
    let t: number;
    if (u <= OPENING_END_U) {
      curves = this.keys;
      t = u / OPENING_END_U;
    } else if (u <= VALLEY_END_U) {
      curves = this.valleyKeys;
      t = (u - OPENING_END_U) / (VALLEY_END_U - OPENING_END_U);
    } else if (u <= FOREST_END_U) {
      curves = this.forestKeys;
      t = (u - VALLEY_END_U) / (FOREST_END_U - VALLEY_END_U);
    } else if (u <= WATER_END_U) {
      curves = this.waterKeys;
      t = (u - FOREST_END_U) / (WATER_END_U - FOREST_END_U);
    } else if (u <= HEIGHTS_END_U) {
      curves = this.heightsKeys;
      t = (u - WATER_END_U) / (HEIGHTS_END_U - WATER_END_U);
    } else {
      curves = this.destinationKeys;
      t = (u - HEIGHTS_END_U) / (1 - HEIGHTS_END_U);
    }
    const p = curves.pos.getPointAt(clamp01(t));
    const l = curves.look.getPointAt(clamp01(t));
    this.camera.position.copy(p);
    this.camera.lookAt(l);
    this.updateSunFocus();
    // M11: while the camera is inside the portal passage, dip exposure
    // so the crossing reads as entering darkness (M05 concern #2 —
    // verified still open: frames 03/04 were as bright as the approach).
    if (u <= OPENING_END_U) {
      const local = this.camera.position.clone().applyMatrix4(this.portalInv);
      const inside = smooth((PORTAL.depth / 2 + 4 - Math.abs(local.z)) / 4);
      this.renderer.toneMappingExposure = BASE_EXPOSURE * (1 - 0.45 * inside);
    } else if (this.renderer.toneMappingExposure !== BASE_EXPOSURE) {
      this.renderer.toneMappingExposure = BASE_EXPOSURE;
    }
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
    this.waterTime.value = performance.now() * 0.001;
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
    if (this.terrainUniforms) {
      for (const u of Object.values(this.terrainUniforms)) {
        (u.value as THREE.Texture | undefined)?.dispose?.();
      }
    }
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
