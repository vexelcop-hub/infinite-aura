import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Milestone 30 — The Photographed Valley pipeline; expanded in M31.
 *
 * The whole authored corridor of the existing journey (approach,
 * pavilion crossing, every garment valley and the terminus run) is
 * dressed with genuine CC0 scanned/photographed assets instead of
 * procedural vegetation and rocks. The M19 route, camera spline,
 * pavilion, garment anchors, catalogue and commerce are untouched.
 * Everything in this module is lazy-loaded after the first frame; when a
 * file cannot be fetched the caller simply keeps the procedural instanced
 * vegetation for that system (graceful fallback).
 *
 * Desktop and mobile get separately optimized derivatives (simplified
 * geometry, quantized + meshopt-compressed vertices, WebP textures capped
 * at 1024px / 512px). Source provenance, licences and processing commands
 * live in docs/photographed-valley.md and public/models/photographed-valley/ATTRIBUTION.md.
 */

/**
 * The photographed corridor (M31): covers the approach, pavilion, all
 * garment valleys and the run to the rim, and every procedural instance
 * the builders scatter (their extents sit inside these bounds). The
 * photographic ground patch uses the same rectangle; scanned trees also
 * form a sparser far layer beyond it on the procedural terrain.
 */
export const PHOTOGRAPHED_ZONE = {
  minX: -95,
  maxX: 95,
  minZ: -175,
  maxZ: 72,
} as const;

export function isInPhotographedZone(x: number, z: number, pad = 0): boolean {
  return (
    x >= PHOTOGRAPHED_ZONE.minX - pad &&
    x <= PHOTOGRAPHED_ZONE.maxX + pad &&
    z >= PHOTOGRAPHED_ZONE.minZ - pad &&
    z <= PHOTOGRAPHED_ZONE.maxZ + pad
  );
}

export type PhotographedModelKind = 'tree' | 'tree2' | 'grass' | 'sorrel' | 'rock';

const MODEL_FILES: Record<PhotographedModelKind, [string, string]> = {
  tree: ['island-tree-01-desktop.glb', 'island-tree-01-mobile.glb'],
  tree2: ['island-tree-02-desktop.glb', 'island-tree-02-mobile.glb'],
  grass: ['grass-medium-01-desktop.glb', 'grass-medium-01-mobile.glb'],
  sorrel: ['shrub-sorrel-01-desktop.glb', 'shrub-sorrel-01-mobile.glb'],
  rock: ['rock-moss-set-02-desktop.glb', 'rock-moss-set-02-mobile.glb'],
};

export function photographedModelUrl(kind: PhotographedModelKind, isMobile: boolean): string {
  const [desktop, mobile] = MODEL_FILES[kind];
  return `/models/photographed-valley/${isMobile ? mobile : desktop}`;
}

export function photographedGroundUrls(isMobile: boolean) {
  const size = isMobile ? 512 : 1024;
  return {
    color: `/textures/photographed-valley/ground013-color-${size}.jpg`,
    normal: `/textures/photographed-valley/ground013-normal-${size}.jpg`,
    roughness: `/textures/photographed-valley/ground013-roughness-${size}.jpg`,
  };
}

export function photographedHdriUrl(isMobile: boolean): string {
  return isMobile
    ? '/environment/day-environment-hdri-011-512.exr'
    : '/environment/day-environment-hdri-011-1k.exr';
}

export interface ObjectStats {
  meshes: number;
  triangles: number;
  vertices: number;
  materials: number;
  textures: number;
  /** Estimated GPU texture memory in MiB, including mipmaps (x4/3). */
  textureMemoryMiB: number;
}

function geometryTriangles(geometry: THREE.BufferGeometry): number {
  const index = geometry.getAttribute('index');
  if (index) return Math.floor(index.count / 3);
  const position = geometry.getAttribute('position');
  return position ? Math.floor(position.count / 3) : 0;
}

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'sheenColorMap',
  'sheenRoughnessMap',
] as const;

export function collectTextures(root: THREE.Object3D): THREE.Texture[] {
  const seen = new Set<string>();
  const textures: THREE.Texture[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      for (const slot of TEXTURE_SLOTS) {
        const tex = (material as unknown as Record<string, unknown>)[slot] as THREE.Texture | null;
        if (tex && !seen.has(tex.uuid)) {
          seen.add(tex.uuid);
          textures.push(tex);
        }
      }
    }
  });
  return textures;
}

/** Triangle / texture-memory accounting used by tests and the M30 report. */
export function summarizeObject3D(root: THREE.Object3D): ObjectStats {
  let meshes = 0;
  let triangles = 0;
  let vertices = 0;
  const materials = new Set<string>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    triangles += geometryTriangles(mesh.geometry);
    const position = mesh.geometry.getAttribute('position');
    if (position && !(mesh as THREE.InstancedMesh).isInstancedMesh) vertices += position.count;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (m) materials.add(m.uuid);
  });
  const textures = collectTextures(root);
  let textureMemoryMiB = 0;
  for (const tex of textures) {
    const image = tex.image as { width?: number; height?: number } | undefined;
    const w = image?.width ?? 0;
    const h = image?.height ?? 0;
    if (w > 0 && h > 0) textureMemoryMiB += (w * h * 4 * (4 / 3)) / (1024 * 1024);
  }
  return { meshes, triangles, vertices, materials: materials.size, textures: textures.length, textureMemoryMiB };
}

/**
 * Normalise a freshly loaded glTF scene for the valley: every mesh casts
 * and receives shadow, colour maps stay sRGB, data maps stay linear, and
 * anisotropy is clamped to the device capability supplied by the caller.
 * GLTFLoader already assigns colour spaces per slot; this pass is the
 * explicit contract (and protects against slot-only textures).
 */
export function preparePhotographedModel(root: THREE.Object3D, maxAnisotropy: number): THREE.Object3D {
  const aniso = Math.max(1, Math.min(16, maxAnisotropy || 8));
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const std = material as THREE.MeshStandardMaterial;
      if (!('envMapIntensity' in std)) continue;
      const slots: Array<[THREE.Texture | null, boolean]> = [
        [std.map, true],
        [std.normalMap, false],
        [std.roughnessMap, false],
        [std.metalnessMap, false],
        [std.aoMap, false],
        [std.emissiveMap, true],
      ];
      for (const [tex, srgb] of slots) {
        if (!tex) continue;
        tex.anisotropy = aniso;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.needsUpdate = true;
      }
    }
  });
  return root;
}

export async function loadPhotographedModel(
  url: string,
  maxAnisotropy: number,
): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  preparePhotographedModel(gltf.scene, maxAnisotropy);
  return gltf.scene;
}

/** Meshes in a loaded source pack whose node name matches (e.g. one rock). */
export function collectNamedMeshes(
  root: THREE.Object3D,
  predicate: (nodeName: string, meshName: string) => boolean,
): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && predicate(obj.name || '', mesh.geometry.name || mesh.name || '')) {
      out.push(mesh);
    }
  });
  return out;
}

export interface Placement {
  x: number;
  z: number;
  rotY: number;
  scale: number;
  /** Fraction of the object's height sunk below the sampled ground. */
  bury?: number;
}

/**
 * Place an object (mesh or whole glTF scene) so its own bounding-box base
 * sits `bury` metres below the ground height at (x, z) — correct grounding
 * on the existing analytic terrain without moving the terrain itself.
 */
export function placeObjectOnGround(
  object: THREE.Object3D,
  placement: Placement,
  groundHeightAt: (x: number, z: number) => number,
): THREE.Object3D {
  object.position.set(0, 0, 0);
  object.rotation.set(0, placement.rotY, 0);
  object.scale.setScalar(placement.scale);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object, true);
  const groundY = groundHeightAt(placement.x, placement.z);
  object.position.set(placement.x, groundY - (placement.bury ?? 0) - box.min.y, placement.z);
  object.updateMatrixWorld(true);
  return object;
}

export interface InstancePlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

/**
 * Build one InstancedMesh from a source-pack mesh + explicit placements.
 * Optional per-instance tints (aligned by index) break up repetition —
 * instance colour multiplies the shared material's diffuse.
 */
export function createInstancedFromMesh(
  source: THREE.Mesh,
  placements: InstancePlacement[],
  name: string,
  tints?: THREE.Color[],
): THREE.InstancedMesh | null {
  if (placements.length === 0) return null;
  const mesh = new THREE.InstancedMesh(source.geometry, source.material, placements.length);
  mesh.name = name;
  const dummy = new THREE.Object3D();
  placements.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (tints?.[i]) mesh.setColorAt(i, tints[i]);
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
