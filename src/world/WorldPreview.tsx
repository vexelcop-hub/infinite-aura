import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight } from 'lucide-react';
import { WorldScene } from './WorldScene';
import { loadValleyHeightfield } from './valleyHeightfield';
import { FOREST_END_U, HEIGHTS_END_U, OPENING_END_U, VALLEY_END_U, WATER_END_U } from './worldLayout';
import { DestinationEditorial } from './DestinationEditorial';
import { GarmentReveal, garmentById } from './GarmentReveal';
import { navigate } from '../utils/router';
import './world.css';

gsap.registerPlugin(ScrollTrigger);

/**
 * THE IMPOSSIBLE PORTAL + THE VALLEY + THE FOREST + THE WATER +
 * THE HEIGHTS + THE DESTINATION — the homepage at `/`.
 * Six chapters on one continuous scroll: the
 * opening (u ≤ OPENING_END_U), The Valley (M06, to VALLEY_END_U),
 * The Forest (M07, to FOREST_END_U), The Water (M08, to WATER_END_U),
 * The Heights (M09, to HEIGHTS_END_U) and The Destination (M10: the
 * journey resolves on the stone terrace into the real INFINITE AURA
 * fashion editorial — catalog, cart and checkout unchanged).
 * Phase 05: the journey is one continuous film — beats carry the
 * narrative (no repeated mid-journey shop buttons; the header Shop
 * route stays one tap away), dwell/glide camera pacing, FOV breath
 * and directional type entrances. Commerce routes are untouched.
 * Reduced-motion and no-WebGL visitors get a static fallback with
 * working shop navigation.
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
      <h1 className="sr-only">INFINITE AURA — An Endless Approach</h1>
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
      </div>
      <DestinationEditorial variant="fallback" />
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
  const valleyBeatRef = useRef<HTMLParagraphElement>(null);
  const forestBeatRef = useRef<HTMLParagraphElement>(null);
  const groveBeatRef = useRef<HTMLParagraphElement>(null);
  const ancientBeatRef = useRef<HTMLParagraphElement>(null);
  const shoreBeatRef = useRef<HTMLParagraphElement>(null);
  const summitBeatRef = useRef<HTMLParagraphElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);
  const glimpseHoodieRef = useRef<HTMLDivElement>(null);
  const glimpseTeeRef = useRef<HTMLDivElement>(null);
  const glimpseShirtRef = useRef<HTMLDivElement>(null);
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
    let cancelled = false;
    // Valley Reconstruction (Phase 08): preload the authored terrain
    // heightfield (binary asset) before constructing the scene so
    // terrainHeightAt, cameras, grounding and vegetation all sample
    // the same authored surface. Failure falls back to the analytic
    // baseline inside the sampler.
    void (async () => {
      await loadValleyHeightfield();
      if (cancelled || !canvasRef.current) return;
      try {
        scene = new WorldScene(canvasRef.current, {
          isMobile,
          onReady: () => setReady(true),
        });
        sceneRef.current = scene;
      } catch {
        setWebglFailed(true);
      }
    })();
    const onResize = () => scene?.onResize();
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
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
      const set = (ref: React.RefObject<HTMLElement | null>, value: number, y = 0, x = 0, scale = 1) => {
        const el = ref.current;
        if (!el) return;
        el.style.opacity = String(value);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
        el.style.visibility = value <= 0.01 ? 'hidden' : 'visible';
      };
      // Opening beats keep their M01–M05 envelopes, remapped into the
      // opening chapter (u ≤ OPENING_END_U) so pacing is unchanged now
      // that the journey continues into The Valley (M06).
      const discover = stage(u, 0.02 * OPENING_END_U, 0.1 * OPENING_END_U, 0.2 * OPENING_END_U, 0.32 * OPENING_END_U);
      set(beatDiscoverRef, discover, -18 * (u > 0.2 * OPENING_END_U ? (u - 0.2 * OPENING_END_U) / (0.12 * OPENING_END_U) : 0));
      const presence = stage(u, 0.36 * OPENING_END_U, 0.48 * OPENING_END_U, 0.58 * OPENING_END_U, 0.72 * OPENING_END_U);
      set(beatPresenceRef, presence, 22 * (1 - presence), -16 * (1 - presence));
      // Valley chapter beats in chapter-local progress (M06 envelopes
      // preserved; the chapter now spans OPENING_END_U..VALLEY_END_U).
      const vu = (u - OPENING_END_U) / (VALLEY_END_U - OPENING_END_U);
      const valley = stage(vu, 0.14, 0.28, 0.48, 0.62);
      set(valleyBeatRef, valley, 16 * (1 - valley));
      const forest = stage(vu, 0.68, 0.78, 0.88, 0.96);
      set(forestBeatRef, forest, 10 * (1 - forest), 26 * (1 - forest));
      // Forest chapter beats + high-clearing finale (M07).
      const fu = (u - VALLEY_END_U) / (FOREST_END_U - VALLEY_END_U);
      const grove = stage(fu, 0.14, 0.24, 0.4, 0.5);
      set(groveBeatRef, grove, 16 * (1 - grove));
      const ancient = stage(fu, 0.57, 0.67, 0.79, 0.89);
      set(ancientBeatRef, ancient, 10 * (1 - ancient), 24 * (1 - ancient));
      // Water chapter beat + promontory finale (M08).
      const wu = (u - FOREST_END_U) / (WATER_END_U - FOREST_END_U);
      const shore = stage(wu, 0.18, 0.3, 0.52, 0.68);
      set(shoreBeatRef, shore, 18 * (1 - shore), 0, 0.96 + 0.04 * shore);
      // Heights chapter beat + high-pass finale (M09).
      const hu = (u - WATER_END_U) / (HEIGHTS_END_U - WATER_END_U);
      const summit = stage(hu, 0.3, 0.44, 0.62, 0.76);
      set(summitBeatRef, summit, -16 * (1 - summit));
      // Destination chapter: as the camera settles on the terrace, the
      // fashion editorial takes the stage (real catalog + cart).
      const du = (u - HEIGHTS_END_U) / (1 - HEIGHTS_END_U);
      const destination = stage(du, 0.6, 0.76, 1.02, 1.05);
      set(destinationRef, destination, 18 * (1 - destination), 0, 0.97 + 0.03 * destination);
      if (destination > 0.55 && destinationRef.current && !destinationRef.current.dataset.revealed) {
        // Phase 06: fire the finale hero's entrance exactly once, as
        // the panel itself becomes the stage (scrolling back up keeps
        // the settled state, like the cards' once-only reveals).
        destinationRef.current.dataset.revealed = '1';
      }
      // Phase 06 garment glimpses — fashion enters the film gradually:
      // curiosity in the forest, appreciation in the heights.
      const setGarment = (ref: React.RefObject<HTMLDivElement | null>, value: number, gr: number) => {
        const el = ref.current;
        if (!el) return;
        el.style.opacity = String(value);
        el.style.setProperty('--gr', gr.toFixed(3));
        el.style.visibility = value <= 0.01 ? 'hidden' : 'visible';
        el.style.pointerEvents = value > 0.5 ? 'auto' : 'none';
      };
      const smooth01 = (v: number) => {
        const c = Math.min(1, Math.max(0, v));
        return c * c * (3 - 2 * c);
      };
      // Hoodie emerges from forest shadow as the grove deepens.
      setGarment(glimpseHoodieRef, stage(fu, 0.34, 0.5, 0.72, 0.88), smooth01((fu - 0.36) / 0.2));
      // Tee pushes into fabric detail through the heights ascent.
      setGarment(glimpseTeeRef, stage(hu, 0.28, 0.46, 0.66, 0.8), smooth01((hu - 0.3) / 0.35));
      // Phase 08: the resort shirt meets the lake at the water
      // chapter's mid-pass, mirrored in the shore beat's hold.
      setGarment(glimpseShirtRef, stage(wu, 0.3, 0.46, 0.68, 0.86), smooth01((wu - 0.34) / 0.3));
      if (destinationRef.current) destinationRef.current.style.pointerEvents = destination > 0.5 ? 'auto' : 'none';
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
      <h1 className="sr-only">INFINITE AURA — An Endless Approach</h1>
      <a className="skip-link" href="#/shop">
        Skip to shop
      </a>

      <header className="world-top">
        <button
          type="button"
          className="world-brand"
          onClick={() => navigate('/')}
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
      <p className="world-beat world-beat--valley" ref={valleyBeatRef}>
        The valley <span className="serif">opens.</span>
      </p>
      <p className="world-beat world-beat--forest" ref={forestBeatRef}>
        Where the forest <span className="serif">waits.</span>
      </p>
      <p className="world-beat world-beat--grove" ref={groveBeatRef}>
        Beneath the <span className="serif">canopy.</span>
      </p>
      <p className="world-beat world-beat--ancient" ref={ancientBeatRef}>
        Where the old trees <span className="serif">stand.</span>
      </p>
      <p className="world-beat world-beat--shore" ref={shoreBeatRef}>
        Where the world <span className="serif">opens wide.</span>
      </p>
      <p className="world-beat world-beat--summit" ref={summitBeatRef}>
        Where the air <span className="serif">thins.</span>
      </p>

      {garmentById('taupe-aura-hoodie') && (
        <GarmentReveal
          product={garmentById('taupe-aura-hoodie') as NonNullable<ReturnType<typeof garmentById>>}
          variant="emerge"
          rootRef={glimpseHoodieRef}
        />
      )}
      {garmentById('eclipse-oversized-tee') && (
        <GarmentReveal
          product={garmentById('eclipse-oversized-tee') as NonNullable<ReturnType<typeof garmentById>>}
          variant="detail"
          rootRef={glimpseTeeRef}
        />
      )}
      {garmentById('sandstudio-cuban-shirt') && (
        <GarmentReveal
          product={garmentById('sandstudio-cuban-shirt') as NonNullable<ReturnType<typeof garmentById>>}
          variant="reflect"
          rootRef={glimpseShirtRef}
        />
      )}

      <div className="world-finale" ref={destinationRef}>
        <DestinationEditorial variant="finale" />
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
