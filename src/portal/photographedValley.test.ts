import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  PHOTOGRAPHED_ZONE,
  collectNamedMeshes,
  createInstancedFromMesh,
  isInPhotographedZone,
  photographedGroundUrls,
  photographedHdriUrl,
  photographedModelUrl,
  placeObjectOnGround,
  summarizeObject3D,
} from './photographedValley';

describe('photographed valley zone', () => {
  it('contains the pavilion crossing and first garment valley only', () => {
    expect(isInPhotographedZone(0, -14)).toBe(true);
    expect(isInPhotographedZone(23, 10)).toBe(true);
    expect(isInPhotographedZone(-31, -39)).toBe(true);
    expect(isInPhotographedZone(0, 40)).toBe(false);
    expect(isInPhotographedZone(0, -60)).toBe(false);
    expect(isInPhotographedZone(45, -14)).toBe(false);
    expect(isInPhotographedZone(PHOTOGRAPHED_ZONE.maxX + 1, -14, 2)).toBe(true);
  });
});

describe('photographed valley asset URLs', () => {
  it('loads separate optimized derivatives per device class', () => {
    expect(photographedModelUrl('tree', false)).toContain('island-tree-01-desktop.glb');
    expect(photographedModelUrl('tree', true)).toContain('island-tree-01-mobile.glb');
    expect(photographedModelUrl('grass', false)).not.toBe(photographedModelUrl('grass', true));
    expect(photographedGroundUrls(false).color).toContain('-1024.jpg');
    expect(photographedGroundUrls(true).color).toContain('-512.jpg');
    expect(photographedHdriUrl(false)).toContain('-1k.exr');
    expect(photographedHdriUrl(true)).toContain('-512.exr');
  });
});

describe('photographed valley measurement', () => {
  it('counts triangles, shared materials/textures and GPU texture memory once', () => {
    const tex = new THREE.Texture();
    tex.image = { width: 64, height: 64 } as unknown as THREE.Texture['image'];
    const mat = new THREE.MeshStandardMaterial({ map: tex, normalMap: tex });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); // 1 triangle
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat));
    const stats = summarizeObject3D(group);
    expect(stats.meshes).toBe(2);
    expect(stats.triangles).toBe(2);
    expect(stats.materials).toBe(1);
    expect(stats.textures).toBe(1);
    expect(stats.textureMemoryMiB).toBeGreaterThan(0.02);
    expect(stats.textureMemoryMiB).toBeLessThan(0.022);
  });
});

describe('photographed valley placement', () => {
  it('grounds an object by its scaled bounding-box base', () => {
    const geo = new THREE.BoxGeometry(2, 3, 2);
    geo.translate(0, 1.5, 0); // base at local y=0, top at y=3
    const obj = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    placeObjectOnGround(obj, { x: 5, z: -7, rotY: 0, scale: 2, bury: 0.5 }, (x) => 10 - x * 0.1);
    expect(obj.position.x).toBe(5);
    expect(obj.position.z).toBe(-7);
    // Ground at x=5 is 9.5; with 0.5 m burial the origin (base) sits at 9.0.
    expect(obj.position.y).toBeCloseTo(9.0);
  });

  it('builds instanced meshes with one matrix per placement', () => {
    const source = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    const inst = createInstancedFromMesh(
      source,
      [
        { x: 1, y: 2, z: 3, rotY: 0, scale: 1 },
        { x: -4, y: 0.5, z: 2, rotY: 1, scale: 2 },
      ],
      'test-instances',
    );
    expect(inst).not.toBeNull();
    expect(inst!.count).toBe(2);
    const m = new THREE.Matrix4();
    inst!.getMatrixAt(1, m);
    expect(m.elements[12]).toBeCloseTo(-4);
    expect(m.elements[13]).toBeCloseTo(0.5);
    expect(m.elements[14]).toBeCloseTo(2);
  });

  it('collects only meshes whose node name matches the source pack', () => {
    const group = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    a.name = 'rock_moss_set_02_rock08';
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    b.name = 'unrelated';
    group.add(a, b);
    const found = collectNamedMeshes(group, (name) => name.includes('rock_moss_set_02_rock'));
    expect(found).toEqual([a]);
  });
});
