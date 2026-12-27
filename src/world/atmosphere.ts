import type { VegetationTier } from './worldLayout';

/**
 * Phase 04 — lighting, atmosphere & cinematic finishing.
 *
 * One coherent configuration for sun/hemi/environment balance,
 * exponential aerial-perspective fog, shadow texel policy and the
 * desktop finishing pass. WorldScene consumes these numbers; the
 * fog-factor mirror here lets tests pin the atmospheric behaviour
 * (near field clear, landmarks veiled but visible, ridges dissolved)
 * without rendering anything.
 */

export interface FinishingConfig {
  /** Desktop chain only; mobile renders direct (no post stack). */
  enabled: boolean;
  /** Max corner darkening (0 = none). Restrained: ≤ 0.25. */
  vignette: number;
  /** Luminance grain amplitude (±). Extremely subtle: ≤ 0.02. */
  grain: number;
  /** Gentle tonal contrast around luma. ≤ 1.08. */
  contrast: number;
}

export interface LightingTierConfig {
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  environmentIntensity: number;
  exposure: number;
  fogColor: string;
  /** FogExp2 density (1/m). */
  fogDensity: number;
  shadowMapSize: number;
  /** Half-extent of the camera-following shadow frustum (m). */
  shadowExtent: number;
  shadowBias: number;
  shadowNormalBias: number;
  finishing: FinishingConfig;
}

export function lightingConfigForTier(tier: VegetationTier): LightingTierConfig {
  const base = {
    sunColor: '#fff3e2',
    sunIntensity: 3.4,
    hemiSkyColor: '#bcd3e8',
    hemiGroundColor: '#77805e',
    hemiIntensity: 0.42,
    environmentIntensity: 0.40,
    exposure: 1.1,
    fogColor: '#9fb4a6',
    fogDensity: 0.00052,
    shadowExtent: 135,
    shadowBias: -0.0002,
    shadowNormalBias: 0.09,
  };
  return tier === 'mobile'
    ? {
        ...base,
        exposure: 1.12,
        shadowMapSize: 1024,
        shadowExtent: 105,
        shadowNormalBias: 0.13,
        finishing: { enabled: false, vignette: 0, grain: 0, contrast: 1 },
      }
    : {
        ...base,
        shadowMapSize: 2048,
        finishing: { enabled: true, vignette: 0.13, grain: 0.008, contrast: 1.03 },
      };
}

/**
 * Mirror of THREE.FogExp2: factor = 1 − exp(−(density · distance)²).
 * Returns how much of the fog colour replaces the surface colour.
 */
export function fogFactorAt(distance: number, density: number): number {
  const d = Math.max(0, distance) * density;
  return 1 - Math.exp(-d * d);
}

/** Selective valley-mist patches (surface-relative heights set by WorldScene). */
export interface MistPatchSpec {
  x: number;
  z: number;
  radius: number;
  opacity: number;
  /** Which surface the patch floats above. */
  surface: 'lake' | 'terrain' | 'river';
  /** Height above that surface (m). */
  lift: number;
}

export const MIST_PATCHES: MistPatchSpec[] = [
  // Lake patches sit over verified deep water (lakeDepthAt > 1 at centre);
  // soft alpha makes any shore overlap invisible where the plane tucks
  // under the bank.
  { x: 190, z: -1080, radius: 150, opacity: 0.1, surface: 'lake', lift: 1.8 },
  { x: 250, z: -1020, radius: 95, opacity: 0.09, surface: 'lake', lift: 1.6 },
  { x: 80, z: -1000, radius: 85, opacity: 0.08, surface: 'lake', lift: 1.6 },
  // Phase 08: dawn mist pooling at the inlet where the camera
  // crosses from river to lake — the forest-to-water threshold.
  { x: 118, z: -945, radius: 78, opacity: 0.1, surface: 'lake', lift: 1.5 },
  // River-channel mist hugging the water through valley and forest.
  { x: -4, z: -330, radius: 110, opacity: 0.06, surface: 'river', lift: 2 },
  { x: 3, z: -620, radius: 90, opacity: 0.05, surface: 'river', lift: 1.8 },
  // Valley-floor drift on the east bank flat (dry land, riverDepth < 0).
  { x: 30, z: -330, radius: 80, opacity: 0.05, surface: 'terrain', lift: 3 },
];

/**
 * Cinematic finishing shader (desktop pass, after OutputPass so it
 * works in display-referred space): gentle S-contrast about luma,
 * a restrained vignette, and extremely subtle animated grain.
 */
export const FINISH_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.13 },
    uGrain: { value: 0.008 },
    uContrast: { value: 1.03 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uContrast;
    varying vec2 vUv;
    float finishHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uContrast);
      vec2 d = (vUv - 0.5) * vec2(1.3, 1.0);
      float vig = 1.0 - uVignette * smoothstep(0.55, 1.05, length(d));
      col *= vig;
      float grain = finishHash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 371.0) - 0.5;
      col += grain * uGrain * (0.35 + 0.65 * (1.0 - luma));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
