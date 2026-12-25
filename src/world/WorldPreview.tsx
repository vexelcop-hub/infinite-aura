import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { WorldScene } from './WorldScene';
import { navigate } from '../utils/router';
import './world.css';

gsap.registerPlugin(ScrollTrigger);

/**
 * THE IMPOSSIBLE PORTAL — isolated preview route (`#/world-preview`).
 * Milestone "01: The New World": Arrival → Reveal → Approach → Crossing
 * → First World Reveal, driven by one scroll. The shipped home portal
 * and all commerce routes are untouched; this route is never promoted
 * to home without visual approval. Reduced-motion and no-WebGL visitors
 * get a composed static fallback with working shop navigation.
 */

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

/** Trapezoid stage envelope: fade in a→b, hold, fade out c→d. */
function stage(u: number, a: number, b: number, c: number, d: number) {
  if (u <= a || u >= d) return 0;
  if (u < b) return (u - a) / (b - a);
  if (u <= c) return 1;
  return 1 - (u - c) / (d - c);
}

function WorldFallback({ reason }: { reason: 'motion' | 'webgl' }) {
  return (
    <div className="world-fallback">
      <p className="world-fallback__brand">
        INFINITE&nbsp;AURA<sup>®</sup>
      </p>
      <p className="world-fallback__line">Discover your aura. Define your presence.</p>
      <p className="world-fallback__note">
        {reason === 'motion'
          ? 'The portal preview moves with your scroll, so it rests here while motion is reduced. The collection is fully open below.'
          : 'The portal preview needs WebGL, which this browser could not provide. The collection is fully open below.'}
      </p>
      <div className="world-fallback__actions">
        <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
          Shop the collection <ArrowRight size={16} />
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => navigate('/classic')}>
          Classic home
        </button>
      </div>
    </div>
  );
}

export function WorldPreview() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const beatDiscoverRef = useRef<HTMLParagraphElement>(null);
  const beatPresenceRef = useRef<HTMLParagraphElement>(null);
  const endCtaRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const [ready, setReady] = useState(false);
  const [isMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760),
  );
  const [reducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [webglOk] = useState(() => typeof window !== 'undefined' && hasWebGL());
  const [webglFailed, setWebglFailed] = useState(false);
  const useFallback = reducedMotion || !webglOk || webglFailed;

  // ------------------------------------------------------------ scene setup
  useEffect(() => {
    if (useFallback || !canvasRef.current) return;
    let scene: WorldScene | null = null;
    try {
      scene = new WorldScene(canvasRef.current, {
        isMobile,
        onReady: () => setReady(true),
      });
      sceneRef.current = scene;
    } catch {
      setWebglFailed(true);
      return;
    }
    const onResize = () => scene?.onResize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [useFallback, isMobile]);

  // ------------------------------------------------------------ the journey
  useEffect(() => {
    if (useFallback) return;
    let lenis: Lenis | null = null;
    let ctx: gsap.Context | undefined;

    const applyText = (u: number) => {
      const set = (ref: React.RefObject<HTMLElement | null>, value: number, y = 0) => {
        const el = ref.current;
        if (!el) return;
        el.style.opacity = String(value);
        el.style.transform = `translateY(${y.toFixed(1)}px)`;
        el.style.visibility = value <= 0.01 ? 'hidden' : 'visible';
      };
      const discover = stage(u, 0.02, 0.1, 0.2, 0.32);
      set(beatDiscoverRef, discover, -18 * (u > 0.2 ? (u - 0.2) / 0.12 : 0));
      const presence = stage(u, 0.36, 0.48, 0.58, 0.72);
      set(beatPresenceRef, presence, 14 * (1 - presence));
      const end = stage(u, 0.8, 0.92, 1.01, 1.02);
      set(endCtaRef, end, 12 * (1 - end));
      if (endCtaRef.current) endCtaRef.current.style.pointerEvents = end > 0.5 ? 'auto' : 'none';
      if (hintRef.current) {
        const h = 1 - Math.min(1, Math.max(0, (u - 0.015) / 0.05));
        hintRef.current.style.opacity = String(h);
        hintRef.current.style.visibility = h <= 0.01 ? 'hidden' : 'visible';
      }
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${u})`;
    };

    const raf = requestAnimationFrame(() => {
      try {
        lenis = new Lenis({
          lerp: 0.09,
          smoothWheel: true,
          syncTouch: false,
          smoothKeyboard: true,
          wheelMultiplier: 1,
          touchMultiplier: 1.4,
        });
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (time: number) => lenis?.raf(time * 1000);
        gsap.ticker.add(tick);
        (lenis as unknown as { __tick?: (t: number) => void }).__tick = tick;
      } catch {
        lenis = null;
      }

      ctx = gsap.context(() => {
        gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: spacerRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => {
              sceneRef.current?.setProgress(self.progress);
              applyText(self.progress);
            },
          },
        });
        applyText(0);
      }, rootRef);
      ScrollTrigger.refresh();
    });

    const onResize = () => ScrollTrigger.refresh();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
      ctx?.revert();
      if (lenis) {
        const tick = (lenis as unknown as { __tick?: (t: number) => void }).__tick;
        if (tick) gsap.ticker.remove(tick);
        lenis.destroy();
      }
    };
  }, [useFallback]);

  if (useFallback) {
    return (
      <div className="world-root">
        <WorldFallback reason={webglFailed || !webglOk ? 'webgl' : 'motion'} />
      </div>
    );
  }

  return (
    <div className="world-root" ref={rootRef}>
      <div className="world-canvas" ref={canvasRef} aria-hidden="true" />
      <a className="skip-link" href="#/shop">
        Skip to shop
      </a>

      <header className="world-top">
        <button
          type="button"
          className="world-brand"
          onClick={() => navigate('/classic')}
          aria-label="INFINITE AURA home"
        >
          INFINITE&nbsp;AURA<sup>®</sup>
        </button>
        <nav className="world-nav" aria-label="World preview">
          <button type="button" onClick={() => navigate('/shop')}>
            Shop
          </button>
          <button type="button" onClick={() => navigate('/story')}>
            Story
          </button>
        </nav>
      </header>

      {!ready && (
        <div className="world-loader" role="status" aria-label="Loading the portal">
          <p className="world-loader__word">
            INFINITE&nbsp;AURA<sup>®</sup>
          </p>
          <div className="world-loader__bar" aria-hidden="true">
            <span />
          </div>
          <p className="world-loader__sub">Opening the threshold</p>
        </div>
      )}

      <p className="world-beat world-beat--discover" ref={beatDiscoverRef}>
        Discover your <span className="serif">aura.</span>
      </p>
      <p className="world-beat world-beat--presence" ref={beatPresenceRef}>
        Define your <span className="serif">presence.</span>
      </p>

      <div className="world-end" ref={endCtaRef}>
        <p className="world-end__line">
          Not just what you wear. <span className="serif">What you become.</span>
        </p>
        <button type="button" className="world-end__cta" onClick={() => navigate('/shop')}>
          Explore the collection <ArrowUpRight size={16} />
        </button>
      </div>

      <div className="world-hint" ref={hintRef} aria-hidden="true">
        <span>Scroll</span>
        <span className="world-hint__line" />
      </div>
      <div className="world-progress" aria-hidden="true">
        <span ref={progressRef} />
      </div>

      <div className="world-spacer" ref={spacerRef} aria-hidden="true" />
    </div>
  );
}
