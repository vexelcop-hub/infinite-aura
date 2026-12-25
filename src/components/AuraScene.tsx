import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * INFINITE AURA® immersive environment.
 *
 * A scroll-driven Three.js world: the visitor travels through the Void
 * past the Monolith, through the Aura Field, past the garment Totems,
 * and arrives at the Threshold. Garments stay central — the 3D world
 * is atmosphere; the HTML chapters carry the shoppable product cards.
 *
 * - Fixed canvas behind the chapter overlay.
 * - Scroll progress (0..1) drives a camera dolly + light choreography.
 * - Falls back to a CSS gradient world when WebGL is unavailable,
 *   when the visitor prefers reduced motion, or on very small screens
 *   with low device memory.
 * - Fully cleaned up on unmount.
 */

interface AuraSceneProps {
  /** Number of chapters — used to map scroll progress to camera stops. */
  chapters: number;
  /** Called with the active chapter index as the visitor scrolls. */
  onChapterChange?: (index: number) => void;
}

const AURA = new THREE.Color('#8b7cf6');
const GOLD = new THREE.Color('#c9a45c');
const BONE = new THREE.Color('#ece7df');

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2') ?? canvas.getContext('webgl'),
    );
  } catch {
    return false;
  }
}

export default function AuraScene({ chapters, onChapterChange }: AuraSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const chapterRef = useRef(0);
  const onChapterRef = useRef(onChapterChange);
  onChapterRef.current = onChapterChange;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isMobile = window.innerWidth < 720;
    if (prefersReducedMotion() || !webglAvailable() || (isMobile && navigator.hardwareConcurrency <= 2)) {
      setFallback(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setFallback(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a0a0c');
    scene.fog = new THREE.FogExp2('#0a0a0c', 0.055);

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 0, 14);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    mount.appendChild(renderer.domElement);

    // ── Lights ──────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight('#2a2740', 0.9);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(AURA, 55, 60, 2);
    keyLight.position.set(5, 3.5, 3);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(GOLD, 28, 55, 2);
    rimLight.position.set(-6, -1.5, -3);
    scene.add(rimLight);

    const travelLight = new THREE.PointLight(BONE, 18, 26, 2);
    scene.add(travelLight);

    // ── Aura particle field ─────────────────────────────────────────────
    const particleCount = isMobile ? 900 : 2400;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      const radius = 6 + Math.random() * 26;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 26;
      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = -Math.random() * 70 + 8;
      const c = Math.random() < 0.72 ? AURA : Math.random() < 0.5 ? GOLD : BONE;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sizes[i] = 0.35 + Math.random() * 0.85;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    particleGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(size * (90.0 / -mv.z), 0.8, 9.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vColor, a * 0.5);
        }
      `,
      vertexColors: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // ── The Monolith — central obsidian slab with aura edge ─────────────
    const monolith = new THREE.Group();
    const slabGeo = new THREE.BoxGeometry(2.4, 9, 0.6);
    const slabMat = new THREE.MeshStandardMaterial({
      color: '#14141a',
      roughness: 0.55,
      metalness: 0.5,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    monolith.add(slab);

    const edgeGeo = new THREE.EdgesGeometry(slabGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: AURA, transparent: true, opacity: 0.9 });
    monolith.add(new THREE.LineSegments(edgeGeo, edgeMat));

    const coreGeo = new THREE.OctahedronGeometry(0.55, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: AURA,
      emissive: AURA,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.1,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.set(0, 0, 0.9);
    monolith.add(core);
    monolith.position.set(2.8, 0.2, -7);
    scene.add(monolith);

    // ── Garment Totems — floating rings marking product chapters ────────
    const totems: THREE.Group[] = [];
    const totemZ = [-16, -28, -40, -52];
    for (let i = 0; i < totemZ.length; i++) {
      const group = new THREE.Group();
      const ringGeo = new THREE.TorusGeometry(1.15, 0.03, 12, 64);
      const ringMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? AURA : GOLD,
        emissive: i % 2 === 0 ? AURA : GOLD,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.4,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      group.add(ring);
      const shardGeo = new THREE.OctahedronGeometry(0.28, 0);
      const shard = new THREE.Mesh(shardGeo, ringMat);
      shard.position.y = 1.7;
      group.add(shard);
      group.position.set(i % 2 === 0 ? 4.4 : -4.6, 0, totemZ[i]);
      scene.add(group);
      totems.push(group);
    }

    // ── Ground reflection plane ─────────────────────────────────────────
    const groundGeo = new THREE.PlaneGeometry(60, 120);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#0c0c10',
      roughness: 0.5,
      metalness: 0.55,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -4.2, -30);
    scene.add(ground);

    // ── Camera path ─────────────────────────────────────────────────────
    const stops = [
      { pos: new THREE.Vector3(0, 0, 14), look: new THREE.Vector3(0, 0, -6) },
      { pos: new THREE.Vector3(2.2, 0.6, 4), look: new THREE.Vector3(0, 0, -6) },
      { pos: new THREE.Vector3(-2.4, -0.4, -6), look: new THREE.Vector3(0, 0, -16) },
      { pos: new THREE.Vector3(1.6, 0.8, -18), look: new THREE.Vector3(0, 0, -28) },
      { pos: new THREE.Vector3(0, 0, -32), look: new THREE.Vector3(0, 0, -44) },
      { pos: new THREE.Vector3(0, 0.4, -44), look: new THREE.Vector3(0, 0, -56) },
    ];

    const smoothPos = stops[0].pos.clone();
    const smoothLook = stops[0].look.clone();
    let progress = 0;
    let raf = 0;
    const clock = new THREE.Clock();

    const update = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const target = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      progress += (target - progress) * 0.075;

      const scaled = progress * (stops.length - 1);
      const i = Math.min(stops.length - 2, Math.floor(scaled));
      const t = scaled - i;
      const eased = t * t * (3 - 2 * t);

      smoothPos.lerpVectors(stops[i].pos, stops[i + 1].pos, eased);
      smoothLook.lerpVectors(stops[i].look, stops[i + 1].look, eased);
      camera.position.copy(smoothPos);
      camera.lookAt(smoothLook);

      const elapsed = clock.getElapsedTime();
      particles.rotation.y = elapsed * 0.014;
      core.rotation.y = elapsed * 0.8;
      core.position.y = Math.sin(elapsed * 1.1) * 0.25;
      monolith.rotation.y = Math.sin(elapsed * 0.25) * 0.12;
      totems.forEach((totem, idx) => {
        totem.rotation.y = elapsed * (0.25 + idx * 0.06);
        totem.position.y = Math.sin(elapsed * 0.7 + idx) * 0.3;
      });
      keyLight.intensity = 900 + Math.sin(elapsed * 0.6) * 120;
      travelLight.position.set(smoothPos.x, smoothPos.y + 1.5, smoothPos.z - 4);

      const activeChapter = Math.min(chapters - 1, Math.floor(progress * chapters));
      if (activeChapter !== chapterRef.current) {
        chapterRef.current = activeChapter;
        onChapterRef.current?.(activeChapter);
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      particleGeo.dispose();
      particleMat.dispose();
      slabGeo.dispose();
      slabMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      totems.forEach((totem) => {
        totem.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
        });
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [chapters]);

  if (fallback) {
    return <div className="experience-fallback" aria-hidden="true" />;
  }
  return <div ref={mountRef} className="experience-canvas" aria-hidden="true" />;
}
