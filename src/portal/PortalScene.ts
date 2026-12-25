import * as THREE from 'three';

/**
 * The Impossible Portal — one continuous procedural 3D space.
 * Arrival (porcelain, z ≈ 0) → Crossing (camera flies through the folded
 * frame as its segments part) → World (soft-black monolith field, z < -12,
 * driven by scroll). No external assets; textures are canvas-generated.
 */

const PORCELAIN = new THREE.Color('#eae8e1');
const OFFWHITE = new THREE.Color('#f7f6f2');
const SOFT_BLACK = new THREE.Color('#252525');
const DARK_BG = new THREE.Color('#161616');
const GREY = new THREE.Color('#a5a5a1');

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function radialTexture(inner: string, outer: string, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.74);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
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

interface Segment {
  mesh: THREE.Mesh;
  dir: THREE.Vector2;
  spin: number;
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

  private segments: Segment[] = [];
  private fins: { mesh: THREE.Mesh; base: THREE.Euler; amp: number }[] = [];
  private floaters: { obj: THREE.Object3D; baseY: number; phase: number; amp: number }[] = [];
  private keyLight: THREE.DirectionalLight;
  private worldLight: THREE.PointLight;
  private dustArrival: THREE.Points;
  private dustWorld: THREE.Points;
  private portalGroup = new THREE.Group();

  private pointer = { x: 0, y: 0 };
  private pointerSmooth = { x: 0, y: 0 };
  private crossing = 0;
  private worldProgress = 0;
  private lookTarget = new THREE.Vector3(0, 3.1, 0);
  private worldBase: THREE.Vector3 | null = null;
  private alcoveAnchors: THREE.Vector3[] = [];
  private projectCallback: ((items: { x: number; y: number; scale: number; opacity: number }[]) => void) | null = null;

  /** Register a per-frame callback receiving each garment alcove's screen position. */
  setProjectCallback(fn: ((items: { x: number; y: number; scale: number; opacity: number }[]) => void) | null) {
    this.projectCallback = fn;
  }
  private start = performance.now();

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

    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 52 : 44, 1, 0.1, 300);
    this.camera.position.set(0, 2.6, this.isMobile ? 17 : 13.5);

    this.scene.background = PORCELAIN.clone();
    this.scene.fog = new THREE.FogExp2(PORCELAIN.clone(), 0.024);

    this.scene.add(new THREE.HemisphereLight(OFFWHITE, new THREE.Color('#b3aea1'), 0.9));

    this.keyLight = new THREE.DirectionalLight(new THREE.Color('#fff3de'), 2.0);
    this.keyLight.position.set(7, 12, 9);
    this.keyLight.castShadow = true;
    const sz = this.isMobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(sz, sz);
    Object.assign(this.keyLight.shadow.camera, { left: -12, right: 12, top: 13, bottom: -4, far: 42 });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0004;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight(new THREE.Color('#dfe6f5'), 0.5);
    rim.position.set(-9, 6, -8);
    this.scene.add(rim);

    this.worldLight = new THREE.PointLight(new THREE.Color('#ffe9c9'), 0, 36, 1.5);
    this.worldLight.position.set(0, 4.5, -14);
    this.scene.add(this.worldLight);

    this.buildArrival();
    this.buildWorld();
    this.dustArrival = this.buildDust(0x8f897b, this.isMobile ? 110 : 240, 3, -3, 13, 5, 9, 0.5);
    this.dustWorld = this.buildDust(0xcfc9ba, this.isMobile ? 200 : 400, -95, -9, 16, 7, 8, 0.55);
    this.scene.add(this.dustArrival, this.dustWorld);

    this.resize();
    window.addEventListener('resize', this.resize);
    this.loop();
  }

  // ------------------------------------------------------------ builders

  private mat(color: THREE.Color, roughness = 0.92): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
  }

  private quad(pts: [number, number][], depth: number, material: THREE.Material): THREE.Mesh {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -depth / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildArrival() {
    // floors: porcelain in front, soft-black beyond the threshold
    const floorLight = new THREE.Mesh(new THREE.PlaneGeometry(80, 36), this.mat(new THREE.Color('#e4e0d5'), 0.97));
    floorLight.rotation.x = -Math.PI / 2;
    floorLight.position.set(0, 0, 17);
    floorLight.receiveShadow = true;
    this.scene.add(floorLight);

    const floorDark = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 120),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#1e1e1e'), roughness: 0.5, metalness: 0.15 }),
    );
    floorDark.rotation.x = -Math.PI / 2;
    floorDark.position.set(0, -0.02, -54);
    floorDark.receiveShadow = true;
    this.scene.add(floorDark);

    const threshold = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.22, 2.8), this.mat(SOFT_BLACK, 0.55));
    threshold.position.set(0, 0.09, 0.3);
    threshold.castShadow = threshold.receiveShadow = true;
    this.scene.add(threshold);

    // ---- portal frame: 8 folded wedges around an irregular opening ----
    const inner: [number, number][] = [
      [-0.92, 2.95], [1.18, 2.76], [1.98, 1.22], [1.56, -1.38],
      [0.66, -2.92], [-1.28, -2.6], [-1.94, -0.42], [-1.68, 1.54],
    ];
    const outer: [number, number][] = [
      [-1.74, 3.94], [1.94, 3.56], [3.14, 1.6], [2.58, -2.04],
      [1.04, -4.04], [-2.04, -3.64], [-3.1, -0.52], [-2.64, 2.14],
    ];
    const depths = [1.15, 0.8, 1.42, 0.9, 1.3, 0.85, 1.18, 1.0];
    const zOffs = [0.3, -0.38, 0.6, -0.2, 0.42, -0.48, 0.18, -0.12];
    const segMats = [
      this.mat(PORCELAIN.clone()),
      this.mat(new THREE.Color('#dedacd')),
      this.mat(SOFT_BLACK.clone(), 0.7),
      this.mat(new THREE.Color('#e8e4d9')),
      this.mat(PORCELAIN.clone()),
      this.mat(GREY.clone(), 0.85),
      this.mat(new THREE.Color('#f0eee6')),
      this.mat(new THREE.Color('#d9d4c7')),
    ];

    this.portalGroup.position.set(0, 3.12, 0);
    this.portalGroup.rotation.y = -0.06;
    const n = inner.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const mesh = this.quad([outer[i], outer[j], inner[j], inner[i]], depths[i], segMats[i]);
      mesh.position.z = zOffs[i];
      mesh.userData.baseZ = zOffs[i];
      this.portalGroup.add(mesh);
      const mid = new THREE.Vector2(
        (outer[i][0] + outer[j][0] + inner[i][0] + inner[j][0]) / 4,
        (outer[i][1] + outer[j][1] + inner[i][1] + inner[j][1]) / 4,
      );
      this.segments.push({
        mesh,
        dir: mid.clone().normalize(),
        spin: (i % 2 === 0 ? 1 : -1) * (0.05 + (i % 3) * 0.03),
      });
    }
    this.scene.add(this.portalGroup);

    // ---- folded fins: thin plates hinged off the frame ----
    const fin = (
      pts: [number, number][],
      pos: [number, number, number],
      rot: [number, number, number],
      material: THREE.Material,
      amp: number,
    ) => {
      const m = this.quad(pts, 0.2, material);
      m.position.set(...pos);
      m.rotation.set(...rot);
      this.scene.add(m);
      this.fins.push({ mesh: m, base: m.rotation.clone(), amp });
      return m;
    };
    fin([[-1.6, -0.5], [1.7, -0.2], [1.5, 0.9], [-1.3, 0.7]], [-2.9, 6.7, 0.9], [0.15, 0.5, -0.42], this.mat(SOFT_BLACK.clone(), 0.65), 1.5);
    fin([[-0.55, -2.2], [0.6, -2.0], [0.5, 2.3], [-0.45, 2.1]], [3.45, 3.0, 1.0], [0, -0.62, 0.1], this.mat(PORCELAIN.clone()), 1.8);
    fin([[-1.5, -0.45], [1.45, -0.3], [1.3, 0.8], [-1.2, 0.6]], [-3.2, 0.55, 1.2], [-0.2, 0.45, 0.35], this.mat(new THREE.Color('#dfdbcf')), 1.3);

    // ---- arrival architecture: angled walls, suspended slab ----
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 11, 9), this.mat(new THREE.Color('#e0dccd'), 0.95));
    wallL.position.set(-9.5, 5.5, -3);
    wallL.rotation.y = 0.5;
    wallL.castShadow = wallL.receiveShadow = true;
    this.scene.add(wallL);

    const wallR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 7), this.mat(new THREE.Color('#dcd8cb'), 0.95));
    wallR.position.set(10.5, 4.5, -5);
    wallR.rotation.y = -0.42;
    wallR.castShadow = wallR.receiveShadow = true;
    this.scene.add(wallR);

    const suspended = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 1.5), this.mat(SOFT_BLACK.clone(), 0.6));
    suspended.position.set(-5.6, 7.6, -5.5);
    suspended.rotation.set(0.08, 0.5, -0.06);
    suspended.castShadow = true;
    this.scene.add(suspended);
    this.floaters.push({ obj: suspended, baseY: 7.6, phase: 0.4, amp: 0.14 });

    // ---- dark interior glimpsed through the opening ----
    const backTex = radialTexture('#33302b', '#0b0b0b');
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 11),
      new THREE.MeshStandardMaterial({ map: backTex, roughness: 1 }),
    );
    back.position.set(0, 3.4, -13);
    this.scene.add(back);

    const corridorMat = this.mat(new THREE.Color('#232323'), 0.9);
    const corrL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 13), corridorMat);
    corrL.position.set(-3.6, 3.6, -7);
    corrL.rotation.y = 0.16;
    this.scene.add(corrL);
    const corrR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 13), corridorMat);
    corrR.position.set(3.7, 3.6, -7);
    corrR.rotation.y = -0.13;
    this.scene.add(corrR);
    const corrTop = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.4, 13), corridorMat);
    corrTop.position.set(0, 7.1, -7);
    corrTop.rotation.z = 0.02;
    this.scene.add(corrTop);
  }

  private buildWorld() {
    /**
     * The First Environment, recomposed (Milestone 02).
     * A deliberate avenue: central runner, terraced platforms, rhythmic
     * pylon stations with spanning lintels, three garment alcoves, and an
     * echo of the arrival portal as the terminus. Nothing is randomly
     * placed — every position is an art-directed array entry.
     */
    const world = new THREE.Group();
    const porcelain = this.mat(PORCELAIN.clone(), 0.9);
    const porcelainDim = this.mat(new THREE.Color('#cfccc0'), 0.94);
    const black = this.mat(SOFT_BLACK.clone(), 0.62);
    const blackSoft = this.mat(new THREE.Color('#1f1f1f'), 0.8);
    const grey = this.mat(GREY.clone(), 0.88);
    const add = (m: THREE.Mesh, x: number, y: number, z: number, ry = 0, rz = 0) => {
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.rotation.z = rz;
      m.castShadow = m.receiveShadow = true;
      world.add(m);
      return m;
    };
    const box = (w: number, h: number, d: number, mat: THREE.Material) =>
      new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    // central runner — the leading line of the avenue
    add(box(3.1, 0.07, 96, this.mat(new THREE.Color('#38372f'), 0.42)), 0, 0.02, -54);
    add(box(0.14, 0.09, 96, grey), -1.85, 0.03, -54);
    add(box(0.14, 0.09, 96, grey), 1.85, 0.03, -54);

    // terraced platforms flanking the path (two tiers, staggered joints)
    add(box(2.6, 0.5, 88, blackSoft), -5.1, 0.25, -52);
    add(box(2.6, 0.5, 88, blackSoft), 5.1, 0.25, -52);
    add(box(1.5, 0.5, 88, this.mat(new THREE.Color('#2a2a28'), 0.85)), -6.9, 0.75, -52);
    add(box(1.5, 0.5, 88, this.mat(new THREE.Color('#2a2a28'), 0.85)), 6.9, 0.75, -52);

    // pylon stations — paired slabs, deliberate height rhythm, angled like pages
    const stations = [-20, -32, -44, -56, -68, -80];
    const hL = [10, 7.5, 12, 8.5, 11, 9];
    const hR = [8, 11, 7.5, 12, 8, 10.5];
    stations.forEach((z, i) => {
      const lean = i % 2 === 0 ? 0.85 : -0.85; // asymmetry alternates
      add(box(1.9, hL[i], 1.25, i === 3 ? black : porcelain), -5.9 - lean * 0.4, hL[i] / 2, z, 0.16, i % 2 ? 0.012 : -0.01);
      add(box(1.7, hR[i], 1.1, i === 1 ? black : i % 2 ? porcelainDim : porcelain), 5.9 + lean * 0.4, hR[i] / 2, z - 1.4, -0.18, i % 2 ? -0.012 : 0.01);
    });

    // spanning lintels — frames the camera passes beneath
    const lintels: [number, number, number, THREE.Material][] = [
      [-26, 9.6, -1.1, porcelain],
      [-50, 10.6, 1.3, black],
      [-74, 9.9, -0.8, porcelainDim],
    ];
    for (const [z, y, off, mat] of lintels) {
      add(box(14.5, 1.05, 1.5, mat), off, y, z, 0, off > 0 ? 0.018 : -0.015);
      // suspended slab tucked beneath, aligned with the lintel — static, structural
      add(box(3.4, 0.16, 1.1, black), off * 1.6, y - 1.15, z + 0.4, 0.3);
    }

    // distant silhouette slabs — depth layers in the fog, fixed positions
    const farSlabs: [number, number, number][] = [
      [-12.5, 15, -26], [13, 17, -42], [-13, 14, -60], [12.5, 18, -78], [-11.5, 13, -90],
    ];
    for (const [x, h, z] of farSlabs) {
      add(box(3.2, h, 2.2, blackSoft), x, h / 2 - 0.5, z, x > 0 ? -0.2 : 0.2);
    }

    // ---- garment alcoves: architectural niches framing real product imagery
    const alcoveDefs: { side: 1 | -1; z: number }[] = [
      { side: -1, z: -34 },
      { side: 1, z: -52 },
      { side: -1, z: -70 },
    ];
    const slitMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3a352a'),
      emissive: new THREE.Color('#ffdfae'),
      emissiveIntensity: 1.6,
      roughness: 0.6,
    });
    for (const def of alcoveDefs) {
      const g = new THREE.Group();
      const backPanel = box(3.8, 5.4, 0.35, this.mat(new THREE.Color('#171717'), 0.95));
      backPanel.position.set(0, 2.9, -1.0);
      const topSlab = box(4.5, 0.55, 1.9, porcelain);
      topSlab.position.set(0, 5.85, -0.2);
      const cheekL = box(0.5, 5.4, 1.9, porcelainDim);
      cheekL.position.set(-2.05, 2.9, -0.2);
      const cheekR = box(0.5, 5.4, 1.9, def.side > 0 ? black : porcelainDim);
      cheekR.position.set(2.05, 2.9, -0.2);
      const plinth = box(4.4, 0.45, 2.1, grey);
      plinth.position.set(0, 0.22, -0.2);
      const slit = box(0.09, 4.6, 0.09, slitMat);
      slit.position.set(def.side > 0 ? -1.72 : 1.72, 2.9, 0.62);
      [backPanel, topSlab, cheekL, cheekR, plinth, slit].forEach((m) => {
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      });
      g.position.set(def.side * 5.6, 0, def.z);
      g.rotation.y = def.side * -0.52; // opening turned toward the path
      world.add(g);
      g.updateMatrixWorld(true);
      const anchor = g.localToWorld(new THREE.Vector3(0, 2.95, 0.75));
      this.alcoveAnchors.push(anchor);
    }

    // ---- terminus: an echo of the arrival portal, monumental and still
    const term = new THREE.Group();
    const tInner: [number, number][] = [
      [-1.7, 5.4], [2.2, 5.0], [3.6, 2.2], [2.9, -2.5],
      [1.2, -5.3], [-2.3, -4.8], [-3.5, -0.8], [-3.0, 2.8],
    ];
    const tOuter: [number, number][] = [
      [-3.2, 7.1], [3.5, 6.4], [5.6, 2.9], [4.6, -3.6],
      [1.9, -7.3], [-3.7, -6.6], [-5.6, -0.9], [-4.8, 3.9],
    ];
    const tMats = [porcelain, porcelainDim, black, porcelain, porcelain, grey, porcelainDim, porcelain];
    const tn = tInner.length;
    for (let i = 0; i < tn; i++) {
      const j = (i + 1) % tn;
      const seg = this.quad([tOuter[i], tOuter[j], tInner[j], tInner[i]], 1.5, tMats[i]);
      term.add(seg);
    }
    term.position.set(0, 6.4, -100);
    world.add(term);

    this.scene.add(world);
  }

  private buildDust(color: number, count: number, zMin: number, zMax: number, xSpread: number, yBase: number, ySpread: number, opacity: number) {
    const rand = mulberry32(count * 31 + 7);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 2 * xSpread;
      pos[i * 3 + 1] = yBase + rand() * ySpread;
      pos[i * 3 + 2] = zMin + rand() * (zMax - zMin);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: 0.055,
      map: dotTexture(),
      transparent: true,
      opacity,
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

  /** t: 0 = arrival composition, 1 = camera has passed through the portal. */
  applyCrossing(rawT: number) {
    const t = clamp01(rawT);
    this.crossing = t;
    const e = smooth(t);

    for (const seg of this.segments) {
      const d = t * (1.5 + seg.dir.length() * 1.1);
      seg.mesh.position.x = seg.dir.x * d;
      seg.mesh.position.y = seg.dir.y * d;
      seg.mesh.position.z = seg.mesh.userData.baseZ - t * 0.7;
      seg.mesh.rotation.z = seg.spin * t;
    }
    for (const f of this.fins) {
      f.mesh.rotation.x = f.base.x + t * f.amp * 0.7;
      f.mesh.rotation.y = f.base.y - t * f.amp;
      f.mesh.rotation.z = f.base.z + t * f.amp * 0.35;
    }

    const camZ = lerp(this.isMobile ? 17 : 13.5, -7.5, e);
    this.camera.position.z = camZ;
    this.camera.position.y = lerp(2.6, 2.0, e);
    this.camera.position.x = lerp(0, 0.25, e);
    this.lookTarget.set(lerp(0, 0.4, e), lerp(3.1, 2.2, e), lerp(0, -40, e));
    this.camera.fov = lerp(this.isMobile ? 52 : 44, 58, e);
    this.camera.updateProjectionMatrix();

    const bg = PORCELAIN.clone().lerp(DARK_BG, e);
    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).color.copy(bg);
      (this.scene.fog as THREE.FogExp2).density = lerp(0.024, 0.017, e);
    }
    this.keyLight.intensity = lerp(2.0, 0.35, e);
    this.worldLight.intensity = lerp(0, 55, smooth(clamp01((t - 0.55) / 0.45)));
  }

  /** p: 0..1 across the First Environment scroll journey. */
  setWorldProgress(rawP: number) {
    this.worldProgress = clamp01(rawP);
    if (this.crossing < 1) this.applyCrossing(1);
    const p = this.worldProgress;
    const e = smooth(p);
    this.camera.position.z = lerp(-7.5, -94, e);
    this.camera.position.y = 2.0 + Math.sin(p * Math.PI * 3) * 0.45 + Math.sin(p * Math.PI) * 0.5;
    this.camera.position.x = Math.sin(p * Math.PI * 2) * 0.9;
    this.lookTarget.set(Math.sin(p * Math.PI * 2 + 0.6) * 1.6, 2.4 + Math.cos(p * Math.PI * 2) * 0.5, this.camera.position.z - 14);
    this.worldLight.position.set(this.camera.position.x, 4.5, this.camera.position.z - 6);
    this.worldLight.intensity = 55;
    this.worldBase = this.camera.position.clone();
  }

  reset() {
    this.crossing = 0;
    this.worldProgress = 0;
    this.worldBase = null;
    for (const seg of this.segments) {
      seg.mesh.position.x = 0;
      seg.mesh.position.y = 0;
      seg.mesh.rotation.z = 0;
      if (seg.mesh.userData.baseZ !== undefined) seg.mesh.position.z = seg.mesh.userData.baseZ;
    }
    this.camera.fov = this.isMobile ? 52 : 44;
    this.camera.updateProjectionMatrix();
    this.applyCrossing(0);
    this.worldProgress = 0;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) m.dispose();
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

    // pointer easing — arrival responsiveness, fades once travelling
    this.pointerSmooth.x += (this.pointer.x - this.pointerSmooth.x) * 0.045;
    this.pointerSmooth.y += (this.pointer.y - this.pointerSmooth.y) * 0.045;
    const influence = 1 - smooth(clamp01(this.crossing)) * 0.85;

    if (this.crossing === 0) {
      // pure arrival: camera breathes and leans toward the pointer
      const baseZ = this.isMobile ? 17 : 13.5;
      this.camera.position.x = this.pointerSmooth.x * 1.5;
      this.camera.position.y = 2.6 - this.pointerSmooth.y * 0.7 + Math.sin(t * 0.45) * 0.06;
      this.camera.position.z = baseZ;
      this.lookTarget.set(this.pointerSmooth.x * 2.2, 3.1 + this.pointerSmooth.y * 1.1, 0);
    } else if (this.worldBase) {
      // travelling / in-world: GSAP + scroll own the camera path; the pointer
      // only adds a gentle, non-accumulating parallax offset around it.
      this.camera.position.x = this.worldBase.x + this.pointerSmooth.x * 0.55;
      this.camera.position.y = this.worldBase.y - this.pointerSmooth.y * 0.3;
    }

    // portal group breathes almost imperceptibly toward the pointer
    this.portalGroup.rotation.y = -0.06 + this.pointerSmooth.x * 0.045 * influence;
    this.portalGroup.rotation.x = this.pointerSmooth.y * 0.02 * influence;

    for (const f of this.floaters) {
      f.obj.position.y = f.baseY + Math.sin(t * 0.4 + f.phase) * f.amp;
    }
    this.dustArrival.rotation.y = t * 0.008;
    this.dustWorld.position.y = Math.sin(t * 0.12) * 0.25;

    this.camera.lookAt(this.lookTarget);
    this.renderer.render(this.scene, this.camera);

    // project garment alcoves to screen space for the DOM vitrines
    if (this.projectCallback && this.crossing >= 1 && this.alcoveAnchors.length) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.updateMatrixWorld();
      const items = this.alcoveAnchors.map((anchor) => {
        const v = anchor.clone().project(this.camera);
        const dz = this.camera.position.z - anchor.z; // >0 = ahead of camera
        const opacity =
          clamp01((24 - dz) / 9) * clamp01((dz + 2.5) / 4.5) * (v.z < 1 ? 1 : 0);
        const dist = this.camera.position.distanceTo(anchor);
        return {
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          scale: Math.min(1.15, Math.max(0.5, 8.5 / Math.max(4, dist))),
          opacity,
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
