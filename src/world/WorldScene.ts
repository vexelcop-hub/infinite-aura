import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { collectNamedMeshes, loadPhotographedModel } from '../portal/photographedValley';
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
  buildVegetationPlacements,
  buildWaterCameraKeys,
  greatWaterLevelAt,
  lakeDepthAt,
  pathCenterX,
  riverCenterX,
  riverDepthAt,
  riverHalfWidthAt,
  routeDistanceAt,
  terrainHeightAt,
  terrainSplatWeights,
  valleyLakeBandAt,
  waterConfigForTier,
  waterYAt,
  LAKE_WAVES,
  WATER_DEEP,
  WATER_FOAM,
  WATER_MID,
  WATER_SHALLOW,
  TERRAIN_GRASS_TINT,
  TERRAIN_SCREE_TINT,
  TERRAIN_SOIL_TINT,
  CHAPTER_BEATS,
  CHAPTER_ORDER,
  beatEase,
  chapterFovAt,
  type CameraKeys,
  type ChapterId,
  type VegetationPlacement,
  type VegetationPlan,
  type VegetationSpeciesId,
 } from './worldLayout';
import { sampleValleyHeightfield } from './valleyHeightfield';
import {
  FINISH_SHADER,
  MIST_PATCHES,
  lightingConfigForTier,
  type LightingTierConfig,
} from './atmosphere';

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
  private lighting: LightingTierConfig;
  private composer: EffectComposer | null = null;
  private finishPass: ShaderPass | null = null;
  private mistPatches: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [];
  private waterTime = { value: 0 };
  private raf = 0;
  private disposed = false;
  private readyFired = false;
  private progress = 0;
  /** elapsed seconds — wind-sway shader clock (uTime) */
  private elapsed = 0;
  /** per-frame wind uniform tickers (one per patched material) */
  private windTickers: Array<() => void> = [];
  private idleDrift = true;
  private driftStart = performance.now();
  private lastScrollAt = performance.now();
  private group = new THREE.Group();
  private isMobile: boolean;
  private onReady?: () => void;

  constructor(
    private container: HTMLElement,
    opts: WorldSceneOptions,
  ) {
    this.isMobile = opts.isMobile;
    this.lighting = lightingConfigForTier(this.isMobile ? 'mobile' : 'desktop');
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
    this.renderer.toneMappingExposure = this.lighting.exposure;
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
    // Phase 04: exponential aerial perspective replaces the linear
    // fog band — near field stays clear, distant ridges veil
    // gradually with no hard horizon cut.
    this.scene.fog = new THREE.FogExp2(
      new THREE.Color(this.lighting.fogColor),
      this.lighting.fogDensity,
    );
    this.scene.add(this.group);

    this.buildLights();
    this.buildFallbackSky();
    this.buildTerrain();
    this.buildRiver();
    this.buildGreatWater();
    this.buildMist();
    this.buildHeightsTerrain();
    this.buildSkyStair();
    this.buildDestinationTerrace();
    this.buildValleyPath();
    this.buildDistantRidges();
    this.buildForestTimber();
    this.buildPortal();
    this.loadVegetation();
    this.loadSky();
    this.setupFinishing();

    this.applyProgress(0);
    // Phase 07 diagnostic: scene facts for the capture tooling
    // (worldstate JSON published alongside the evidence frames).
    (window as unknown as { __auraDiag?: () => unknown }).__auraDiag = () => {
      const waterInfo = (name: string) => {
        const o = this.scene.getObjectByName(name) as THREE.Mesh | undefined;
        if (!o) return { name, missing: true };
        const geo = o.geometry as THREE.BufferGeometry;
        const depthAttr = geo.getAttribute('aDepth') as THREE.BufferAttribute | undefined;
        let maxDepth = -999;
        if (depthAttr) {
          for (let i = 0; i < depthAttr.count; i++) maxDepth = Math.max(maxDepth, depthAttr.getX(i));
        }
        const m = o.material as THREE.Material;
        return {
          name,
          visible: o.visible,
          attrs: Object.keys(geo.attributes),
          maxDepth,
          matType: m.type,
          side: m.side,
          transparent: m.transparent,
        };
      };
      const progs = (
        this.renderer.info as unknown as {
          programs?: Array<{ diagnostics?: { runnable?: boolean; name?: string } }>;
        }
      ).programs;
      return {
        progress: this.progress,
        camPos: this.camera.position.toArray(),
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        programs: progs
          ? progs.map((p) => ({ runnable: p.diagnostics?.runnable ?? null, name: p.diagnostics?.name ?? '' }))
          : null,
        water: [waterInfo('great-water'), waterInfo('river')],
      };
    };
    this.loop();
    this.onResize();
  }

  // ------------------------------------------------------------------ setup

  private get maxAnisotropy() {
    return Math.min(this.isMobile ? 8 : 16, this.renderer.capabilities.getMaxAnisotropy() || 8);
  }

  /**
   * Phase 04 — desktop-only finishing chain: RenderPass → OutputPass
   * (ACES + sRGB, honours the live exposure incl. the portal dip) →
   * one custom pass (restrained vignette/grain/contrast). Mobile
   * renders direct — no post stack, no full-screen cost.
   */
  private setupFinishing() {
    if (!this.lighting.finishing.enabled) return;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );
    composer.addPass(new RenderPass(this.scene, this.camera));
    composer.addPass(new OutputPass());
    const pass = new ShaderPass(FINISH_SHADER);
    pass.uniforms.uVignette.value = this.lighting.finishing.vignette;
    pass.uniforms.uGrain.value = this.lighting.finishing.grain;
    pass.uniforms.uContrast.value = this.lighting.finishing.contrast;
    composer.addPass(pass);
    this.composer = composer;
    this.finishPass = pass;
  }

  /** Soft radial mist texture: three overlapping blobs, irregular edge. */
  private makeMistTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    const blob = (x: number, y: number, r: number, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    blob(128, 128, 126, 0.85);
    blob(88, 118, 70, 0.5);
    blob(172, 138, 78, 0.45);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Phase 04 — selective valley mist: a handful of large, nearly
   * invisible soft patches floating just above the lake/valley/river
   * surfaces. They break up the mid-distance without ever covering a
   * landmark; opacity ≤ 0.09. One shared texture, six cheap draws,
   * slow ±5 m drift in the loop.
   */
  private buildMist() {
    const tex = this.makeMistTexture();
    MIST_PATCHES.forEach((spec, i) => {
      const y =
        spec.surface === 'lake'
          ? greatWaterLevelAt(spec.z) + spec.lift
          : spec.surface === 'river'
            ? waterYAt(spec.z) + spec.lift
            : terrainHeightAt(spec.x, spec.z) + spec.lift;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color('#d7e5d8'),
        transparent: true,
        opacity: spec.opacity,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.radius * 2, spec.radius * 2), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = i * 1.7;
      mesh.position.set(spec.x, y, spec.z);
      mesh.renderOrder = 6;
      mesh.name = 'valley-mist';
      this.scene.add(mesh);
      this.mistPatches.push({ mesh, baseX: spec.x, phase: i * 1.93 });
    });
  }

  /**
   * Phase 05 — living vegetation: vertex-shader wind sway on the
   * shared species materials. Displacement grows with local height
   * (trunks stay planted, canopies breathe), phase comes from the
   * instance's world position so neighbours never sway in sync,
   * plus a fine flutter. Vertex-only cost; rocks/debris excluded.
   * Shares the water clock uniform (same global timebase).
   */
  private applyWindSway(
    mat: THREE.Material,
    plantHeight: number,
    amp: number,
  ): void {
    if (!mat || (mat as THREE.MeshStandardMaterial).userData.windPatched) return;
    const prev = mat.onBeforeCompile;
    mat.userData.windPatched = true;
    // Drive the sway clock from every frame (uTime is shader-uniform
    // bound, no per-frame allocation).
    const tickWind = () => {
      const u = (mat as THREE.MeshStandardMaterial).userData.windUniforms as
        | { uTime?: { value: number } }
        | undefined;
      if (u?.uTime) u.uTime.value = this.elapsed;
    };
    if (!this.windTickers.includes(tickWind)) this.windTickers.push(tickWind);
    mat.onBeforeCompile = (shader, renderer) => {
      (mat as THREE.MeshStandardMaterial).userData.windUniforms = shader.uniforms;
      prev?.(shader, renderer);
      shader.uniforms.uWindTime = this.waterTime;
      shader.uniforms.uPlantH = { value: Math.max(plantHeight, 0.05) };
      shader.uniforms.uWindAmp = { value: amp };
      shader.vertexShader =
        'uniform float uWindTime;\nuniform float uPlantH;\nuniform float uWindAmp;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            float windH = clamp(position.y / uPlantH, 0.0, 1.0);
            #ifdef USE_INSTANCING
              vec3 wIPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            #else
              vec3 wIPos = vec3(0.0);
            #endif
            float wPh = wIPos.x * 0.37 + wIPos.z * 0.43;
            float wSway = sin(uWindTime * 1.15 + wPh) + 0.55 * sin(uWindTime * 2.3 + wPh * 1.7);
            float wFlutter = sin(uWindTime * 5.1 + wPh * 3.1 + position.y * 2.0) * 0.35;
            transformed.x += (wSway * 0.75 + wFlutter * 0.25) * windH * windH * uWindAmp;
            transformed.z += (cos(uWindTime * 0.93 + wPh * 1.3) * 0.6 + wFlutter * 0.2) * windH * windH * uWindAmp;
          }`,
        );
    };
  }

  /**
   * Naturalism weathering for architecture: world-space grime that
   * is independent of UVs (extrude/box mix). Low-frequency blotches
   * plus vertical streaks darken and warm the surface and roughen
   * it, so porcelain/stone read aged-in-place instead of pristine
   * archviz. Applied to portal, Sky Stair and destination stone.
   */
  private applyWeathering(mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial): void {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 vWorldPosW;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vWorldPosW = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader =
        'varying vec3 vWorldPosW;\n' +
        'float natHashW(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }\n' +
        'float natNoiseW(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(natHashW(i), natHashW(i + vec2(1.0, 0.0)), f.x), mix(natHashW(i + vec2(0.0, 1.0)), natHashW(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float natAge = smoothstep(0.38, 0.85, natNoiseW(vWorldPosW.xz * 0.045 + vWorldPosW.y * 0.017) * 0.72 + natNoiseW(vWorldPosW.xz * 0.33 + vWorldPosW.y * 0.05) * 0.28);
            float natStreak = natNoiseW(vec2((vWorldPosW.x + vWorldPosW.z) * 0.85, vWorldPosW.y * 0.022));
            diffuseColor.rgb *= 1.0 - natAge * 0.10;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.93, 0.89, 0.80), natAge * 0.55);
            diffuseColor.rgb *= 1.0 - smoothstep(0.60, 0.92, natStreak) * 0.07;`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            roughnessFactor = clamp(roughnessFactor + natAge * 0.10 + (natNoiseW(vWorldPosW.xz * 0.21) - 0.5) * 0.14, 0.05, 1.0);`,
          );
    };
  }

  private buildLights() {
    const cfg = this.lighting;
    const sun = new THREE.DirectionalLight(new THREE.Color(cfg.sunColor), cfg.sunIntensity);
    this.sun = sun;
    sun.position.copy(WORLD_SUN_DIR).multiplyScalar(240);
    sun.castShadow = true;
    sun.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
    // M07: the shadow frustum follows the camera focus (snapped to
    // texel grid in updateSunFocus), so canopy shadows stay present
    // from the portal to the deep forest at constant texel density —
    // instead of a static ±80 m box that only ever covered the opening.
    sun.shadow.camera.left = -cfg.shadowExtent;
    sun.shadow.camera.right = cfg.shadowExtent;
    sun.shadow.camera.top = cfg.shadowExtent;
    sun.shadow.camera.bottom = -cfg.shadowExtent;
    sun.shadow.camera.near = 60;
    sun.shadow.camera.far = 420;
    sun.shadow.bias = cfg.shadowBias;
    sun.shadow.normalBias = cfg.shadowNormalBias;
    sun.target.position.set(0, 0, -20);
    this.scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(
      new THREE.Color(cfg.hemiSkyColor),
      new THREE.Color(cfg.hemiGroundColor),
      cfg.hemiIntensity,
    );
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
    const texel = (this.lighting.shadowExtent * 2) / this.lighting.shadowMapSize;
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
          this.scene.environmentIntensity = this.lighting.environmentIntensity;
        } finally {
          pmrem.dispose();
        }
        this.scene.environmentRotation.set(0, WORLD_SKY_ROTATION_Y, 0);
        this.scene.background = tex;
        this.scene.backgroundIntensity = 0.72;
        // Phase 07: soften the solar disc — at 0 blur the HDR sun
        // blooms into a hard starburst whenever it crosses frame.
        this.scene.backgroundBlurriness = 0.12;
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
      color: new THREE.Color(1.02, 1.01, 0.99),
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
        'float natHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }\nfloat natNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(natHash(i), natHash(i + vec2(1.0, 0.0)), f.x), mix(natHash(i + vec2(0.0, 1.0)), natHash(i + vec2(1.0, 1.0)), f.x), f.y); }\nuniform sampler2D tGrassD;\nuniform sampler2D tSoilD;\nuniform sampler2D tRockD;\nuniform sampler2D tScreeD;\nuniform sampler2D tGrassN;\nuniform sampler2D tSoilN;\nuniform sampler2D tRockN;\nuniform sampler2D tScreeN;\nvarying vec4 vSplat;\nvarying vec3 vWorldPosT;\nvarying vec3 vWorldNormalT;\n' +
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
              diffuseColor.rgb *= texture2D(tGrassD, uvA).rgb * vec3(${TERRAIN_GRASS_TINT.join(', ')}) * vSplat.x
                + texture2D(tSoilD, uvA).rgb * vec3(${TERRAIN_SOIL_TINT.join(', ')}) * vSplat.y
                + rockAlb * vec3(0.96, 0.95, 0.93) * vSplat.z
                + texture2D(tScreeD, uvA).rgb * vec3(${TERRAIN_SCREE_TINT.join(', ')}) * vSplat.w;
              float natMacro = natNoise(vWorldPosT.xz * 0.008 + vec2(11.7, -5.2)) * 0.6
                + natNoise(vWorldPosT.xz * 0.03 + vec2(-3.1, 8.4)) * 0.4;
              diffuseColor.rgb *= 0.72 + natMacro * 0.50;
              diffuseColor.rgb *= 0.88 + natNoise(vWorldPosT.xz * 0.33 + vec2(4.7, 1.3)) * 0.26;
              diffuseColor.rgb *= 0.96 + natNoise(vWorldPosT.xz * 1.35 + vec2(-2.8, 5.9)) * 0.08;
            }`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            {
              float steepC = 1.0 - clamp(vWorldNormalT.y, 0.0, 1.0);
              diffuseColor.rgb *= mix(1.0, 0.88, smoothstep(0.3, 0.65, steepC));
            }`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            roughnessFactor = clamp(dot(vSplat, vec4(0.95, 0.92, 0.88, 0.96)) * (0.92 + natNoise(vWorldPosT.xz * 0.05 + vec2(2.2, 6.1)) * 0.16), 0.05, 1.0);`,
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
              vec2 uvN2 = vWorldPosT.xz * 1.15;
              vec3 tn2 = (texture2D(tGrassN, uvN2).rgb * 2.0 - 1.0) * vSplat.x
                + (texture2D(tSoilN, uvN2).rgb * 2.0 - 1.0) * vSplat.y
                + (texture2D(tRockN, uvN2).rgb * 2.0 - 1.0) * vSplat.z
                + (texture2D(tScreeN, uvN2).rgb * 2.0 - 1.0) * vSplat.w;
              tn = tn * 0.62 + tn2 * 0.38;
              tn *= mix(0.45, 1.0, 1.0 - smoothstep(140.0, 480.0, length(vViewPosition)));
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
    const CENTER_Z = -560;
    // Valley Reconstruction (Phase 08): graded tensor-grid terrain — one
    // continuous mesh whose cells are fine (2.5 m desktop / 4 m mobile)
    // inside the authored valley extent so the erosion relief resolves
    // as real silhouette, growing geometrically outside it.
    const fine = this.isMobile ? 3 : 2.5;
    const gradedAxis = (min: number, max: number, fMin: number, fMax: number, step: number): number[] => {
      const pts: number[] = [];
      const left: number[] = [];
      let w = step;
      let x = fMin;
      while (x > min) {
        w = Math.min(w * 1.4, 26);
        x = Math.max(min, x - w);
        left.unshift(x);
      }
      pts.push(...left);
      for (let v = fMin; v < fMax - 1e-6; v += step) pts.push(v);
      pts.push(fMax);
      w = step;
      x = fMax;
      while (x < max) {
        w = Math.min(w * 1.4, 26);
        x = Math.min(max, x + w);
        pts.push(x);
      }
      return pts;
    };
    const xs = gradedAxis(-850, 850, -360, 360, fine);
    const zs = gradedAxis(-850, 850, 40, 620, fine); // local z (world −520…60)
    const colsN = xs.length;
    const rowsN = zs.length;
    const vertCount = colsN * rowsN;
    const positions = new Float32Array(vertCount * 3);
    const cols = new Float32Array(vertCount * 3);
    const splats = new Float32Array(vertCount * 4);
    const cGrass = new THREE.Color('#435c2c');
    const cLush = new THREE.Color('#44592b');
    const cDry = new THREE.Color('#6f6247');
    const cEarth = new THREE.Color('#67583f');
    const cWet = new THREE.Color('#5c5546');
    const cRock = new THREE.Color('#8f8d81');
    const cForest = new THREE.Color('#354722');
    const cSite = new THREE.Color('#b3ab9c');
    const c = new THREE.Color();
    let vi = 0;
    for (let r = 0; r < rowsN; r++) {
      for (let ci = 0; ci < colsN; ci++) {
        const wx = xs[ci];
        const wz = zs[r] + CENTER_Z;
        const h = terrainHeightAt(wx, wz);
        positions[vi * 3] = wx;
        positions[vi * 3 + 1] = h;
        positions[vi * 3 + 2] = zs[r];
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
        c.lerp(cEarth, smooth((h - 9) / 14) * 0.22);
        // Hybrid Valley prototype: baked curvature AO from the authored
        // heightfield grounds the relief (faded out at the grid edge).
        const vs = sampleValleyHeightfield(wx, wz);
        if (vs) c.multiplyScalar((1 - (1 - vs.ao) * vs.w * 0.65) * (1 - 0.3 * vs.flow * vs.w));
        cols[vi * 3] = c.r;
        cols[vi * 3 + 1] = c.g;
        cols[vi * 3 + 2] = c.b;
        const sw = terrainSplatWeights(wx, wz);
        let sGrass = sw.grass, sSoil = sw.soil, sRock = sw.rock, sScree = sw.scree;
        if (vs && vs.w > 0) {
          // Authored channels steer the photo-layer mix on valley
          // slopes: scree gathers on talus below cliff bands, wet
          // soil darkens gully floors (flow also darkens vertex
          // colour above). Outside the valley extent vs is null.
          sScree = clamp01(sScree + vs.talus * vs.w * 0.5 * (1 - sRock));
          sSoil = clamp01(sSoil + vs.flow * vs.w * 0.25);
          // Valley-local rockiness: authored wall slopes carry more
          // bare rock than the global splat thresholds give (without
          // changing placement ecology elsewhere).
          const wallSteep =
            Math.abs(terrainHeightAt(wx + 2, wz) - terrainHeightAt(wx - 2, wz)) +
            Math.abs(terrainHeightAt(wx, wz + 2) - terrainHeightAt(wx, wz - 2));
          const rockBoost = clamp01((wallSteep / 4 - 0.42) / 0.55) * 0.4 * vs.w;
          sRock = clamp01(sRock + rockBoost * (1 - sRock));
          const sum = sGrass + sSoil + sRock + sScree;
          if (sum > 0) { sGrass /= sum; sSoil /= sum; sRock /= sum; sScree /= sum; }
        }
        splats[vi * 4] = sGrass;
        splats[vi * 4 + 1] = sSoil;
        splats[vi * 4 + 2] = sRock;
        splats[vi * 4 + 3] = sScree;
        vi++;
      }
    }
    const indices = new Uint32Array(Math.max(0, (colsN - 1) * (rowsN - 1) * 6));
    let ii = 0;
    for (let r = 0; r < rowsN - 1; r++) {
      for (let ci = 0; ci < colsN - 1; ci++) {
        const a = r * colsN + ci;
        const b = a + 1;
        const d = a + colsN;
        const e = d + 1;
        indices[ii++] = a; indices[ii++] = d; indices[ii++] = b;
        indices[ii++] = b; indices[ii++] = d; indices[ii++] = e;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splats, 4));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    const mat = this.createTerrainMaterial();
    const terrain = new THREE.Mesh(geo, mat);
    terrain.position.set(0, 0, CENTER_Z);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  /**
   * Phase 03 — shared water shader (lake + river). A physical material
   * with injected world-space detail: analytic depth colour from a
   * baked aDepth attribute (terrainHeightAt − water level), alpha
   * shore fade, animated foam breakup at the waterline, wind/flow
   * scrolled noise normals over the swell sine-gradient, sheltered/
   * exposed variation, and Fresnel-modulated roughness. No planar
   * reflector — reflections are the PMREM environment + sun GGX,
   * which keeps cost flat (two draw calls total).
   */
  private makeWaterMaterial(kind: 'lake' | 'river'): THREE.MeshStandardMaterial {
    const cfg = waterConfigForTier(this.isMobile ? 'mobile' : 'desktop');
    // Phase 07 round 5: simplified to MeshStandardMaterial, with the
    // normal-perturbation and roughness injections removed. The
    // Physical-material version with the full injection suite
    // rendered nothing in CI captures (river and lake absent from
    // every frame since the Phase 03 rewrite) while the same
    // injection patterns work on the terrain/portal materials.
    // Depth colour/alpha/foam + vertex swell carry the water look
    // at journey distances; capture diagnostics (__auraDiag +
    // worldstate JSON) guard against silent shader failure.
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(WATER_MID),
      roughness: kind === 'lake' ? 0.09 : 0.08,
      metalness: 0,
      envMapIntensity: kind === 'lake' ? 1.35 : 1.65,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    // River and lake share this factory with different injected code;
    // without distinct cache keys three reuses the first-compiled
    // program for both materials.
    mat.customProgramCacheKey = () => 'aura-water-' + kind;
    const waves = LAKE_WAVES.slice(0, kind === 'lake' ? cfg.waves : 0);
    const waveDisp = waves
      .map(
        (w) =>
          `transformed.y += sin(dot(position.xz, vec2(${w.dirX}, ${w.dirZ})) + uTime * ${w.speed}) * ${w.amp};`,
      )
      .join('\n          ');
    const foamGLSL =
      kind === 'lake'
        ? `
          float foamN = waterNoise(aquaPos * 0.85 + vec2(aquaTime * 0.30, aquaTime * 0.21));
          ${cfg.foamOctaves > 1 ? 'foamN = foamN * 0.65 + 0.35 * waterNoise(aquaPos * 2.15 - vec2(aquaTime * 0.42, aquaTime * 0.3));' : ''}
          float foam = (1.0 - smoothstep(0.0, 0.55, vDepth)) * smoothstep(0.60, 0.82, foamN) * (0.35 + 0.65 * aquaShelter);
          aquaCol = mix(aquaCol, uFoam, clamp(foam * 0.55, 0.0, 0.55));`
        : '';
    const alphaGLSL =
      kind === 'lake'
        ? 'diffuseColor.a = mix(0.30, 0.97, smoothstep(0.0, 1.5, vDepth)) * vFade;'
        : 'diffuseColor.a = (0.62 + 0.35 * aquaDf) * vFade * mix(0.5, 1.0, smoothstep(-0.02, 0.14, vDepth));';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterTime;
      shader.uniforms.uShallow = { value: new THREE.Color(WATER_SHALLOW) };
      shader.uniforms.uMid = { value: new THREE.Color(WATER_MID) };
      shader.uniforms.uDeep = { value: new THREE.Color(WATER_DEEP) };
      shader.uniforms.uFoam = { value: new THREE.Color(WATER_FOAM) };
      shader.vertexShader =
        'uniform float uTime;\nattribute float aDepth;\nattribute float aFade;\nvarying vec3 vWorldPos;\nvarying float vDepth;\nvarying float vFade;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          ${waveDisp}`,
        ).replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vDepth = aDepth;
          vFade = aFade;`,
        );
      shader.fragmentShader =
        'uniform float uTime;\nuniform vec3 uShallow;\nuniform vec3 uMid;\nuniform vec3 uDeep;\nuniform vec3 uFoam;\nvarying vec3 vWorldPos;\nvarying float vDepth;\nvarying float vFade;\n' +
        'float waterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }\n' +
        'float waterNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x), mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
            vec2 aquaPos = vWorldPos.xz;
            float aquaTime = uTime;
            float aquaDf = 1.0 - exp(-max(vDepth, 0.0) * 0.42);
            vec3 aquaCol = mix(uShallow, uMid, smoothstep(0.05, 0.55, aquaDf));
            aquaCol = mix(aquaCol, uDeep, smoothstep(0.5, 0.95, aquaDf));
            float aquaShelter = ${kind === 'lake' ? 'waterNoise(aquaPos * 0.012 + 7.3)' : '0.5'};
            ${foamGLSL}
            diffuseColor.rgb = aquaCol;
            ${alphaGLSL}`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            // Valley Reconstruction: animated ripple normals so the
            // surface glints with sky/sun reflection instead of a flat
            // frosted tint (same viewMatrix conversion the terrain
            // injection uses; compiled into the proven standard
            // material — no physical-material suite).
            float wE = 0.32;
            vec2 wUvA = vWorldPos.xz * 0.5 + vec2(uTime * 0.10, uTime * 0.062);
            vec2 wUvB = vWorldPos.xz * 1.65 - vec2(uTime * 0.15, -uTime * 0.045);
            float wn0 = waterNoise(wUvA) + 0.5 * waterNoise(wUvB);
            float wnx = waterNoise(wUvA + vec2(wE, 0.0)) + 0.5 * waterNoise(wUvB + vec2(wE, 0.0));
            float wnz = waterNoise(wUvA + vec2(0.0, wE)) + 0.5 * waterNoise(wUvB + vec2(0.0, wE));
            vec3 wRipple = normalize(vec3((wn0 - wnx) * 0.38, 1.0, (wn0 - wnz) * 0.38));
            vec3 wWorldN = normalize(mix(vec3(0.0, 1.0, 0.0), wRipple, 0.6));
            normal = normalize((viewMatrix * vec4(wWorldN, 0.0)).xyz);
          }`,
        );
    };
    return mat;
  }

  private buildRiver() {
    // The ribbon follows the water-level profile and widens into
    // the lake basin (riverHalfWidthAt), running the full valley length
    // to the forest gate. Edges tuck below the carved banks.
    // Phase 03: per-vertex depth (centre deep, banks dry) drives the
    // colour/alpha shore fade; aFade dissolves the tail into the lake
    // surface where the levels converge (z −720…−772).
    const fractions = [-1, -0.55, 0, 0.55, 1];
    const positions: number[] = [];
    const depths: number[] = [];
    const fades: number[] = [];
    const indices: number[] = [];
    let row = 0;
    for (let z = -22; z >= -795; z -= 3) {
      const cx = riverCenterX(z);
      const wy = waterYAt(z);
      const half = riverHalfWidthAt(z);
      const tf = Math.min(1, Math.max(0, (-700 - z) / 72));
      const fade = 1 - tf * tf * (3 - 2 * tf);
      for (const f of fractions) {
        const af = Math.abs(f);
        const edge = af >= 0.99 ? -0.16 : af > 0.6 ? -0.05 : 0;
        const x = cx + f * half;
        positions.push(x, wy + edge, z);
        depths.push(Math.max(-0.3, Math.min(4, riverDepthAt(x, z))));
        fades.push(fade);
      }
      if (row > 0) {
        const a = (row - 1) * fractions.length;
        const b = row * fractions.length;
        for (let k = 0; k < fractions.length - 1; k++) {
          indices.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1);
        }
      }
      row++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
    geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fades, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const river = new THREE.Mesh(geo, this.makeWaterMaterial('river'));
    river.name = 'river';
    river.receiveShadow = true;
    river.renderOrder = 2;
    this.scene.add(river);
  }

  /**
   * M08/Phase 03 — the great water body: one draw call. Depth is baked
   * per-vertex from the analytic terrain (islands and shores therefore
   * grade correctly with no extra geometry), swell rides in the vertex
   * shader, and all surface detail lives in the shared Phase 03 water
   * shader (makeWaterMaterial).
   */
  private buildGreatWater() {
    const cfg = waterConfigForTier(this.isMobile ? 'mobile' : 'desktop');
    const X0 = -320;
    const X1 = 640;
    const Z0 = -740;
    const Z1 = -1500;
    const SEG_X = cfg.lakeSegs;
    const SEG_Z = cfg.lakeSegs;
    const positions: number[] = [];
    const depths: number[] = [];
    const fades: number[] = [];
    const indices: number[] = [];
    for (let iz = 0; iz <= SEG_Z; iz++) {
      const z = Z0 + ((Z1 - Z0) * iz) / SEG_Z;
      const level = greatWaterLevelAt(z);
      for (let ix = 0; ix <= SEG_X; ix++) {
        const x = X0 + ((X1 - X0) * ix) / SEG_X;
        positions.push(x, level, z);
        depths.push(Math.max(-1, Math.min(14, lakeDepthAt(x, z))));
        fades.push(1);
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
    geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
    geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fades, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const water = new THREE.Mesh(geo, this.makeWaterMaterial('lake'));
    water.name = 'great-water';
    water.receiveShadow = true;
    water.renderOrder = 3;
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
    this.applyWeathering(deckMat);
    this.applyWeathering(wallMat);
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
    this.applyWeathering(deckMat);
    this.applyWeathering(wallMat);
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
    const cEdge = new THREE.Color('#7a7159');
    const cMid = new THREE.Color('#8d8271');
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
          indices.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1);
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
      clearcoat: 0.12,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.55,
      vertexColors: true,
    });
    this.applyWeathering(mat);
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
    // Round 9: the tilted ceiling lining plane hung BELOW the
    // lintel's lower curve into the opening and rendered as a
    // pure-black trapezoid (fully shadowed, envMapIntensity
    // 0.16, passage exposure dip). The lintel's own underside +
    // bevels carry the passage top — plane removed.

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
    this.applyWeathering(stoneMat);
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

  /**
   * Phase 02 — ecological vegetation. Deterministic placements come
   * from worldLayout.buildVegetationPlacements (zone densities, Phase
   * 01 splat gates, landmark clearances, desktop/mobile tiers). Each
   * species+LOD is loaded once and instanced in spatial chunks so
   * frustum culling works per chunk; near-route chunks cast shadows,
   * far chunks do not. A species that fails to load is skipped.
   */
  private loadVegetation() {
    const tier = this.isMobile ? 'mobile' : 'desktop';
    let plan: VegetationPlan;
    try {
      plan = buildVegetationPlacements(tier);
    } catch {
      return;
    }
    const urlFor = (species: VegetationSpeciesId, lod: 'hi' | 'lo') =>
      `/models/vegetation-ph02/${species}-${this.isMobile || lod === 'lo' ? 'mobile' : 'desktop'}.glb`;
    void (async () => {
      const combos = new Map<string, { species: VegetationSpeciesId; lod: 'hi' | 'lo' }>();
      const collect = (list: VegetationPlacement[]) => {
        for (const p of list) combos.set(`${p.species}|${p.lod}`, { species: p.species, lod: p.lod });
      };
      collect(plan.trees);
      collect(plan.saplings);
      collect(plan.bushes);
      collect(plan.grass);
      collect(plan.debris);
      collect(plan.rocks);
      const models = new Map<string, THREE.Group>();
      await Promise.all(
        [...combos.values()].map(async ({ species, lod }) => {
          try {
            const m = await loadPhotographedModel(urlFor(species, lod), this.maxAnisotropy);
            if (!this.disposed) models.set(`${species}|${lod}`, m);
          } catch {
            /* species skipped — the ecosystem degrades gracefully */
          }
        }),
      );
      if (this.disposed) return;
      // Bake each mesh's GLTF node transform into its geometry before
      // instancing. The Phase 02 GLBs store quantized positions whose
      // real-world scale/offset live on the node (tree nodes: scale
      // ~2.5 + metres of lift); instancing the raw geometry dropped
      // those transforms — trees rendered squashed and half-buried
      // at ~40% authored height, rock sub-meshes floated beside
      // their placements, and grass/bush sub-parts collapsed to the
      // instance origin. After the bake, geometry sits in authored
      // model space. Normalized (quantized) attributes are
      // denormalized to Float32 first so the bake applies in metres.
      const boxes = new Map<string, THREE.Box3>();
      for (const [key, model] of models) {
        model.updateMatrixWorld(true);
        const baked = new Set<THREE.BufferGeometry>();
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || baked.has(mesh.geometry)) return;
          baked.add(mesh.geometry);
          const geo = mesh.geometry;
          for (const attrName of ['position', 'normal'] as const) {
            const attr = geo.getAttribute(attrName) as THREE.BufferAttribute | undefined;
            if (attr && attr.normalized) {
              // count * itemSize, NOT attr.array.length: these GLBs
              // carry interleaved accessors whose backing array spans
              // the full stride — sizing by it produced a corrupt
              // non-integer-count attribute and NaN positions after
              // applyMatrix4 (round 6/7 trees culled by NaN bounds).
              const arr = new Float32Array(attr.count * attr.itemSize);
              for (let i = 0; i < attr.count; i++) {
                arr[i * attr.itemSize] = attr.getX(i);
                if (attr.itemSize > 1) arr[i * attr.itemSize + 1] = attr.getY(i);
                if (attr.itemSize > 2) arr[i * attr.itemSize + 2] = attr.getZ(i);
                if (attr.itemSize > 3) arr[i * attr.itemSize + 3] = attr.getW(i);
              }
              geo.setAttribute(attrName, new THREE.BufferAttribute(arr, attr.itemSize));
            }
          }
          geo.applyMatrix4(mesh.matrixWorld);
          geo.computeBoundingBox();
          geo.computeBoundingSphere();
        });
        // Node transforms are baked now — reset them so bounding
        // passes see authored model space, not a double transform.
        model.traverse((obj) => {
          obj.position.set(0, 0, 0);
          obj.quaternion.identity();
          obj.scale.set(1, 1, 1);
        });
        model.updateMatrixWorld(true);
        boxes.set(key, new THREE.Box3().setFromObject(model, true));
      }
      this.addVegetationCategory('trees', plan.trees, 200, 0.12, models, boxes);
      this.addVegetationCategory('saplings', plan.saplings, 200, 0.1, models, boxes);
      this.addVegetationCategory('bushes', plan.bushes, 170, 0.05, models, boxes);
      this.addVegetationCategory('grass', plan.grass, 120, 0.02, models, boxes);
      this.addVegetationCategory('debris', plan.debris, 200, 0.04, models, boxes);
      this.addVegetationCategory('rocks', plan.rocks, 200, 0.1, models, boxes);
    })();
  }

  private addVegetationCategory(
    catKey: keyof VegetationPlan,
    placements: VegetationPlacement[],
    chunkSize: number,
    sink: number,
    models: Map<string, THREE.Group>,
    boxes: Map<string, THREE.Box3>,
  ) {
    if (!placements.length) return;
    const isRock = catKey === 'rocks';
    // Group by species + LOD + spatial chunk.
    const groups = new Map<string, { species: VegetationSpeciesId; lod: 'hi' | 'lo'; list: VegetationPlacement[] }>();
    for (const p of placements) {
      const cx = Math.floor((p.x + 800) / chunkSize);
      const cz = Math.floor((p.z + 2900) / chunkSize);
      const key = `${p.species}|${p.lod}|${cx}:${cz}`;
      let g = groups.get(key);
      if (!g) {
        g = { species: p.species, lod: p.lod, list: [] };
        groups.set(key, g);
      }
      g.list.push(p);
    }
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (const g of groups.values()) {
      const mkey = `${g.species}|${g.lod}`;
      const model = models.get(mkey);
      const modelBox = boxes.get(mkey);
      if (!model || !modelBox) continue;
      const meshes = collectNamedMeshes(model, () => true);
      if (!meshes.length) continue;
      // Shadow participation by chunk distance to the trail corridor.
      let ccx = 0;
      let ccz = 0;
      for (const p of g.list) {
        ccx += p.x;
        ccz += p.z;
      }
      ccx /= g.list.length;
      ccz /= g.list.length;
      const castShadow =
        (catKey === 'trees' || catKey === 'saplings' || catKey === 'rocks') &&
        routeDistanceAt(ccx, ccz) < 280;
      // Rock sets distribute instances across sub-rocks; every other
      // species instances all of its parts with the same placements.
      const perSource: VegetationPlacement[][] = meshes.map(() => []);
      if (isRock) {
        g.list.forEach((p, i) => perSource[i % meshes.length].push(p));
      } else {
        for (const list of perSource) list.push(...g.list);
      }
      const windAmp =
        catKey === 'grass' ? 0.05 : catKey === 'bushes' ? 0.1 : catKey === 'saplings' ? 0.16 : 0.3;
      meshes.forEach((source, si) => {
        const list = perSource[si];
        if (!list.length) return;
        if (catKey !== 'rocks' && catKey !== 'debris') {
          this.applyWindSway(
            source.material as THREE.Material,
            modelBox.max.y - modelBox.min.y,
            windAmp,
          );
        }
        const geo = source.geometry;
        const baseY = isRock ? (geo.boundingBox?.min.y ?? 0) : modelBox.min.y;
        const inst = new THREE.InstancedMesh(geo, source.material, list.length);
        inst.name = `veg-${g.species}-${g.lod}`;
        // Rounds 9-11: rocks sink proportionally (18% of height)
        // and — like debris and bushes — plant by the LOWEST
        // terrain under their footprint (4 rotated corners), not
        // the centre height. Centre grounding left wide boulders
        // floating on steep faces (round-9 valley/forest frames);
        // the footprint minimum embeds the downhill edge by
        // construction. Rocks additionally nestle halfway from
        // centre height toward the footprint minimum so crest
        // boulders read seated, not perched (round-10 f06).
        const rockH = isRock ? (geo.boundingBox!.max.y - geo.boundingBox!.min.y) : 0;
        const groundByFootprint = isRock || catKey === 'debris' || catKey === 'bushes';
        const fpBox = isRock ? geo.boundingBox! : modelBox;
        const fpR =
          (isRock ? 0.45 : 0.6) *
          Math.hypot(fpBox.max.x - fpBox.min.x, fpBox.max.z - fpBox.min.z);
        const bushH =
          catKey === 'bushes' ? modelBox.max.y - modelBox.min.y : 0;
        list.forEach((p, i) => {
          let gy = p.y;
          if (groundByFootprint) {
            const r = fpR * p.scale;
            const c = Math.cos(p.rotY);
            const sn = Math.sin(p.rotY);
            for (const [lx, lz] of [[r, r], [r, -r], [-r, r], [-r, -r]] as const) {
              gy = Math.min(gy, terrainHeightAt(p.x + lx * c + lz * sn, p.z - lx * sn + lz * c));
            }
          }
          // Round 12: bushes/debris nestle like rocks too (the
          // forest-frame rooibos at (42,-613) still floated on
          // its bank); bushes also sink 20% of their height.
          const nestle =
            isRock || catKey === 'bushes' || catKey === 'debris'
              ? 0.5 * (p.y - gy)
              : 0;
          const rs =
            (isRock ? 0.18 * rockH * p.scale : 0) +
            (catKey === 'bushes' ? 0.2 * bushH * p.scale : 0) +
            nestle;
          dummy.position.set(p.x, gy - baseY * p.scale - sink - rs, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          let shade = p.shade;
          // Naturalism: per-instance hue jitter so identical species
          // instances don't read as clones. Deterministic in (x, z).
          const jh = Math.abs((Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453) % 1);
          const jg = Math.abs((Math.sin(p.x * 26.651 + p.z * 11.135) * 28001.8384) % 1);
          const tintR = 0.9 + jh * 0.2;
          const tintG = 0.94 + jg * 0.13;
          const tintB = 0.86 + jh * 0.18;
          if (catKey === 'grass') {
            if (p.z < -430) shade *= 0.82; // forest shade
            if (p.y > 45) color.setRGB(shade * 1.06 * tintR, shade * 0.98 * tintG, shade * 0.74 * tintB); // alpine dry tint
            else color.setRGB(shade * tintR, shade * tintG, shade * 0.96 * tintB);
          } else {
            color.setRGB(shade * tintR, shade * tintG, shade * tintB);
          }
          inst.setColorAt(i, color);
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.castShadow = castShadow;
        inst.receiveShadow = true;
        inst.frustumCulled = true;
        inst.computeBoundingSphere();
        this.group.add(inst);
      });
    }
  }

  // ------------------------------------------------------------------- loop

  setProgress(u: number) {
    this.progress = clamp01(u);
    this.lastScrollAt = performance.now();
    // First real scroll ends the idle drift for good — the journey is the
    // visitor's from here (the opening frame stays still while they study).
    if (u > 0.002) this.idleDrift = false;
    this.applyProgress(this.progress);
  }

  /** Chapter boundary fractions in order (opening → destination). */
  private chapterBounds(): number[] {
    return [0, OPENING_END_U, VALLEY_END_U, FOREST_END_U, WATER_END_U, HEIGHTS_END_U, 1];
  }

  private chapterCurves(): CameraKeys[] {
    return [this.keys, this.valleyKeys, this.forestKeys, this.waterKeys, this.heightsKeys, this.destinationKeys];
  }

  /** Beat-eased sample of one chapter (dwell → glide → settle, gaze lead). */
  private sampleChapter(idx: number, tRaw: number): { pos: THREE.Vector3; look: THREE.Vector3; eased: number } {
    const curves = this.chapterCurves()[idx];
    const beat = CHAPTER_BEATS[CHAPTER_ORDER[idx]];
    const eased = beatEase(clamp01(tRaw), beat.dwellIn, beat.dwellOut);
    return {
      pos: curves.pos.getPointAt(eased),
      look: curves.look.getPointAt(clamp01(eased + beat.lookLead)),
      eased,
    };
  }

  private applyProgress(u: number) {
    // Phase 05: one continuous film. Six chapters share endpoints;
    // per-chapter beats (dwell/glide/settle) shape the speed, a
    // short cross-blend at each join removes tangent pops, and the
    // focal length breathes with the story. Fully scroll-reversible.
    const bounds = this.chapterBounds();
    let idx = CHAPTER_ORDER.length - 1;
    for (let i = 0; i < CHAPTER_ORDER.length; i++) {
      if (u <= bounds[i + 1]) { idx = i; break; }
    }
    const span = bounds[idx + 1] - bounds[idx];
    const t = span > 0 ? (u - bounds[idx]) / span : 0;
    const primary = this.sampleChapter(idx, t);
    let { pos, look } = primary;
    const BLEND_HW = 0.01;
    // Cross-blend across the nearest chapter join (either side).
    for (const bIdx of [idx - 1, idx]) {
      const boundary = bounds[bIdx + 1];
      if (boundary === undefined || Math.abs(u - boundary) >= BLEND_HW) continue;
      const otherIdx = u < boundary ? idx + 1 : idx - 1;
      if (otherIdx < 0 || otherIdx >= CHAPTER_ORDER.length) continue;
      const otherT = u < boundary ? 0 : 1;
      const other = this.sampleChapter(otherIdx, otherT);
      const wRaw = (u - (boundary - BLEND_HW)) / (2 * BLEND_HW);
      const w = clamp01(wRaw) * clamp01(wRaw) * (3 - 2 * clamp01(wRaw));
      if (u < boundary) {
        pos = primary.pos.clone().lerp(other.pos, w);
        look = primary.look.clone().lerp(other.look, w);
      } else {
        pos = other.pos.clone().lerp(primary.pos, w);
        look = other.look.clone().lerp(primary.look, w);
      }
      break;
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    // Phase 07 diagnostic: live camera state for the capture tooling
    // (e2e WORLDSTATE log). Harmless in production.
    (window as unknown as { __auraCam?: unknown }).__auraCam = {
      u,
      pos: pos.toArray(),
      look: look.toArray(),
      fov: this.camera.fov,
    };
    const targetFov = chapterFovAt(CHAPTER_ORDER[idx] as ChapterId, primary.eased, this.isMobile);
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.updateSunFocus();
    // M11: while the camera is inside the portal passage, dip exposure
    // so the crossing reads as entering darkness.
    if (u <= OPENING_END_U) {
      const local = this.camera.position.clone().applyMatrix4(this.portalInv);
      const inside = smooth((PORTAL.depth / 2 + 4 - Math.abs(local.z)) / 4);
      this.renderer.toneMappingExposure = this.lighting.exposure * (1 - 0.45 * inside);
    } else if (this.renderer.toneMappingExposure !== this.lighting.exposure) {
      this.renderer.toneMappingExposure = this.lighting.exposure;
    }
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.elapsed += 1 / 60;
    for (const tick of this.windTickers) tick();
    if (this.idleDrift && this.progress < 0.002) {
      // M02 pre-scroll life: a slow breathing drift (±0.9 m over ~30 s) so
      // the first frame feels alive and monumental before any scroll.
      // Reduced-motion visitors never reach this scene (static fallback),
      // so this motion is opt-out by platform preference already.
      const t = performance.now() - this.driftStart;
      const p = this.keys.pos.getPointAt(0);
      const l = this.keys.look.getPointAt(CHAPTER_BEATS.opening.lookLead);
      this.camera.position.set(
        p.x + Math.sin(t * 0.00021) * 0.9,
        p.y + Math.sin(t * 0.00013 + 1.7) * 0.35,
        p.z + Math.cos(t * 0.00017) * 0.6,
      );
      this.camera.lookAt(l);
    } else if (this.progress >= 0.002) {
      // Phase 05 stationary life: when the scroll rests for a few
      // seconds, the frame breathes (±0.2 m over ~20 s, ramped in)
      // so the world feels alive at any chapter, not only at rest.
      const idleFor = performance.now() - this.lastScrollAt;
      if (idleFor > 2600) {
        this.applyProgress(this.progress);
        const ramp = Math.min(1, (idleFor - 2600) / 2400);
        const amp = ramp * ramp * (3 - 2 * ramp);
        const t = performance.now() * 0.001;
        this.camera.position.x += Math.sin(t * 0.35) * 0.22 * amp;
        this.camera.position.y += Math.sin(t * 0.27 + 1.3) * 0.13 * amp;
        this.camera.position.z += Math.cos(t * 0.31) * 0.18 * amp;
      }
    }
    this.waterTime.value = performance.now() * 0.001;
    for (const p of this.mistPatches) {
      p.mesh.position.x = p.baseX + Math.sin(this.waterTime.value * 0.01 + p.phase) * 5;
    }
    if (this.composer && this.finishPass) {
      this.finishPass.uniforms.uTime.value = this.waterTime.value;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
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
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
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
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
