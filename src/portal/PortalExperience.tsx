import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, ArrowUpRight, RotateCcw, ShoppingBag } from 'lucide-react';
import { PortalScene } from './PortalScene';
import { useCart } from '../context/CartContext';
import { PRODUCTS, COLLECTIONS } from '../data/products';
import { navigate, shopUrl } from '../utils/router';
import './portal.css';

gsap.registerPlugin(ScrollTrigger);

/** Featured garments presented inside the world's architectural alcoves.
 *  Order matches PortalScene alcoveAnchors (left → right → left). */
const GARMENT_IDS = ['eclipse-oversized-tee', 'raw-selvedge-baggy-jean', 'infinite-cuban-chain'];
const GARMENTS = GARMENT_IDS.map((id) => PRODUCTS.find((p) => p.id === id)!).filter(Boolean);

type Phase = 'loading' | 'arrival' | 'crossing' | 'world';

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

export function PortalExperience() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PortalScene | null>(null);
  const crossTweenRef = useRef<gsap.core.Tween | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const skipBtnRef = useRef<HTMLButtonElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const arrivalUiRef = useRef<HTMLDivElement>(null);
  const garmentRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  const [phase, setPhase] = useState<Phase>('loading');
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [webglOk] = useState(() => typeof window !== 'undefined' && hasWebGL());
  const [webglFailed, setWebglFailed] = useState(false);
  const useFallback = reducedMotion || !webglOk || webglFailed;

  const { count, openCart } = useCart();

  // ------------------------------------------------------------ scene setup
  useEffect(() => {
    if (useFallback || !canvasRef.current) {
      setPhase('arrival');
      return;
    }
    let scene: PortalScene | null = null;
    try {
      scene = new PortalScene(canvasRef.current, {
        onReady: () => setPhase((p) => (p === 'loading' ? 'arrival' : p)),
      });
      sceneRef.current = scene;
      // Project garment vitrines into their 3D alcoves every frame (direct
      // DOM writes — no React re-render at 60fps).
      scene.setProjectCallback((items) => {
        items.forEach((it, i) => {
          const el = garmentRefs.current[i];
          if (!el) return;
          // Keep vitrines inside the viewport (portrait phones have a very
          // narrow horizontal FOV — alcoves would otherwise sit off-screen).
          const halfW = 150 * it.scale;
          const halfH = 190 * it.scale;
          const cx = Math.min(window.innerWidth - halfW, Math.max(halfW, it.x));
          const cy = Math.min(window.innerHeight - halfH, Math.max(halfH, it.y));
          el.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%) scale(${it.scale})`;
          el.style.opacity = String(it.opacity);
          el.style.pointerEvents = it.opacity > 0.55 ? 'auto' : 'none';
          el.style.visibility = it.opacity <= 0.01 ? 'hidden' : 'visible';
        });
      });
    } catch {
      setWebglFailed(true);
      setPhase('arrival');
      return;
    }

    const onPointer = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      scene?.setPointer(nx, ny);
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointer);
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [useFallback]);

  // ------------------------------------------------------------ crossing
  const enterWorld = useCallback(() => {
    crossTweenRef.current = null;
    window.scrollTo(0, 0);
    setPhase('world');
  }, []);

  const skipCrossing = useCallback(() => {
    if (crossTweenRef.current) {
      crossTweenRef.current.kill();
      crossTweenRef.current = null;
    }
    sceneRef.current?.applyCrossing(1);
    enterWorld();
  }, [enterWorld]);

  const startCrossing = useCallback(() => {
    if (phase !== 'arrival') return;
    if (useFallback) {
      enterWorld();
      return;
    }
    setPhase('crossing');
    requestAnimationFrame(() => skipBtnRef.current?.focus());

    const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    const state = { t: 0 };
    crossTweenRef.current = gsap.to(state, {
      t: 1,
      duration: isMobile ? 2.6 : 3.4,
      ease: 'power2.inOut',
      onUpdate: () => {
        sceneRef.current?.applyCrossing(state.t);
        if (progressRef.current) progressRef.current.style.transform = `scaleX(${state.t})`;
      },
      onComplete: () => enterWorld(),
    });

    if (arrivalUiRef.current) {
      gsap.to(arrivalUiRef.current, {
        opacity: 0,
        y: -18,
        duration: 0.7,
        ease: 'power2.out',
      });
    }
  }, [phase, useFallback, enterWorld]);

  // ------------------------------------------------------------ world scroll journey
  useEffect(() => {
    if (phase !== 'world' || useFallback) return;
    let lenis: Lenis | null = null;
    let ctx: gsap.Context | undefined;

    const raf = requestAnimationFrame(() => {
      try {
        lenis = new Lenis({ duration: 1.15, smoothWheel: true, touchMultiplier: 1.4 });
        lenisRef.current = lenis;
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (time: number) => lenis?.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
        (lenis as unknown as { __tick?: (t: number) => void }).__tick = tick;
      } catch {
        lenis = null;
      }

      ctx = gsap.context(() => {
        const ch1 = '.chapter--one';
        const ch2 = '.chapter--two';
        const ch3 = '.chapter--three';
        const hint = '.scroll-hint';
        gsap.set(ch2, { opacity: 0, y: 70 });
        gsap.set(ch3, { opacity: 0, y: 70 });
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: spacerRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.6,
            onUpdate: (self) => sceneRef.current?.setWorldProgress(self.progress),
          },
        });
        tl.to(hint, { opacity: 0, duration: 0.06 }, 0)
          .to(ch1, { opacity: 0, y: -60, duration: 0.18 }, 0.02)
          .to(ch2, { opacity: 1, y: 0, duration: 0.2 }, 0.26)
          .to(ch2, { opacity: 0, y: -60, duration: 0.16 }, 0.58)
          .to(ch3, { opacity: 1, y: 0, duration: 0.2 }, 0.74);
        sceneRef.current?.setWorldProgress(0);
      }, rootRef);
      ScrollTrigger.refresh();
    });

    return () => {
      cancelAnimationFrame(raf);
      ctx?.revert();
      if (lenis) {
        const tick = (lenis as unknown as { __tick?: (t: number) => void }).__tick;
        if (tick) gsap.ticker.remove(tick);
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [phase, useFallback]);

  const returnToPortal = useCallback(() => {
    lenisRef.current?.scrollTo(0, { immediate: true });
    window.scrollTo(0, 0);
    sceneRef.current?.reset();
    if (arrivalUiRef.current) gsap.set(arrivalUiRef.current, { opacity: 1, y: 0 });
    setPhase('arrival');
  }, []);

  const scrollExplore = useCallback(() => {
    const target = window.innerHeight * 1.7;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { duration: 1.6 });
    else window.scrollTo({ top: target, behavior: 'smooth' });
  }, []);

  const isWorld = phase === 'world';

  return (
    <div className={`portal-root ${isWorld ? 'portal-root--world' : ''}`} ref={rootRef}>
      {/* 3D canvas (or CSS fallback) */}
      {!useFallback && <div className="portal-canvas" ref={canvasRef} aria-hidden="true" />}
      {useFallback && <CssPortal />}

      {/* loader */}
      <AnimatePresence>
        {phase === 'loading' && (
          <motion.div
            className="portal-loader"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            aria-label="Loading the portal"
          >
            <p className="portal-loader__word">INFINITE&nbsp;AURA<sup>®</sup></p>
            <div className="portal-loader__bar" aria-hidden="true"><span /></div>
            <p className="portal-loader__sub">Preparing the threshold</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ARRIVAL UI */}
      {(phase === 'arrival' || phase === 'crossing') && (
        <div className="arrival-ui" ref={arrivalUiRef}>
          <header className="arrival-top">
            <p className="arrival-brand">INFINITE&nbsp;AURA<sup>®</sup></p>
            <p className="arrival-note">Milestone 01 — The Impossible Portal</p>
          </header>

          <div className="arrival-bottom">
            <div className="arrival-title">
              <p className="arrival-eyebrow">You are still outside</p>
              <h1 aria-label="Infinite Aura">
                <span className="mask-line"><span className="mask-line__inner d1">INFINITE</span></span>
                <span className="mask-line"><span className="mask-line__inner d2">AURA<sup>®</sup></span></span>
              </h1>
              <p className="arrival-tag">The art of dressing is the new aura.</p>
            </div>

            <div className="arrival-enter">
              <p className="arrival-enter__hint">Cross the threshold</p>
              <button
                type="button"
                className="enter-btn"
                onClick={startCrossing}
                disabled={phase === 'crossing'}
                aria-label="Enter Infinite Aura — cross the portal"
              >
                <span>Enter</span>
                <ArrowRight size={20} aria-hidden />
              </button>
              <p className="arrival-enter__sub">Move your cursor — the portal notices.</p>
            </div>
          </div>

          <p className="arrival-corner arrival-corner--l" aria-hidden="true">PORCELAIN HALL — 001</p>
          <p className="arrival-corner arrival-corner--r" aria-hidden="true">8.5241° N / 76.9366° E</p>
        </div>
      )}

      {/* CROSSING UI */}
      {phase === 'crossing' && (
        <div className="crossing-ui">
          <p className="crossing-label">Crossing</p>
          <div className="crossing-track" aria-hidden="true">
            <div className="crossing-fill" ref={progressRef} />
          </div>
          <button
            type="button"
            ref={skipBtnRef}
            className="skip-btn"
            onClick={skipCrossing}
          >
            Skip intro
          </button>
        </div>
      )}

      {/* WORLD */}
      {isWorld && (
        <>
          <WorldHud
            bagCount={count}
            onBag={openCart}
            onExplore={scrollExplore}
            onCollections={() => navigate('/shop')}
            onAbout={() => navigate('/story')}
          />

          {!useFallback ? (
            <>
              <div className="world-chapters" aria-hidden={false}>
                <section className="chapter chapter--one">
                  <p className="chapter-eyebrow">You have entered Infinite Aura®</p>
                  <h2>
                    What you
                    <br />
                    <span className="hollow-light">wear</span> is only
                    <br />
                    the beginning.
                  </h2>
                </section>

                <section className="chapter chapter--two">
                  <p className="chapter-eyebrow">The First Environment</p>
                  <blockquote>
                    “Not just what you wear.
                    <br />
                    What you <em>become</em>.”
                  </blockquote>
                  <p className="chapter-copy">
                    Porcelain halls give way to shadow and stone. Every silhouette here is a
                    decision — the Infinite Aura world begins the moment you step through.
                  </p>
                </section>

                <section className="chapter chapter--three">
                  <p className="chapter-eyebrow">Beyond the frame — The Aura Shift</p>
                  <h2>
                    This is only
                    <br />
                    the <span className="hollow-light">threshold.</span>
                  </h2>
                  <nav className="collection-index" aria-label="Collections">
                    {COLLECTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => navigate(shopUrl({ collection: c.id }).replace('#', ''))}
                      >
                        <span className="collection-index__num">{c.index}</span>
                        <span className="collection-index__name">{c.name}</span>
                        <span className="collection-index__mood">{c.mood}</span>
                        <ArrowUpRight size={17} aria-hidden />
                      </button>
                    ))}
                  </nav>
                  <div className="chapter-actions">
                    <button type="button" className="btn btn--bone" onClick={() => navigate('/shop')}>
                      Shop Everything <ArrowUpRight size={16} />
                    </button>
                    <button type="button" className="btn btn--light-ghost" onClick={returnToPortal}>
                      <RotateCcw size={15} /> Return to the Portal
                    </button>
                  </div>
                </section>
              </div>
              {/* Garment vitrines — projected into the 3D alcoves by PortalScene */}
              {GARMENTS.map((p, i) => (
                <a
                  key={p.id}
                  ref={(el) => {
                    garmentRefs.current[i] = el;
                  }}
                  className="garment-vitrine"
                  href={`#/product/${p.id}`}
                  aria-label={`View ${p.name} — ${p.collectionLabel}, ${p.category}`}
                  style={{ opacity: 0, visibility: 'hidden' }}
                >
                  <span className="garment-vitrine__imgwrap">
                    <img src={p.image} alt={p.alt} loading="lazy" decoding="async" />
                  </span>
                  <span className="garment-vitrine__meta">
                    <span className="garment-vitrine__eyebrow">
                      {p.collectionLabel} · {p.category}
                    </span>
                    <span className="garment-vitrine__name">{p.name}</span>
                    <span className="garment-vitrine__cta">
                      View piece <ArrowRight size={14} aria-hidden />
                    </span>
                  </span>
                </a>
              ))}
              <p className="scroll-hint" aria-hidden="true">
                Scroll to travel <span className="scroll-hint__line" />
              </p>
              <div className="world-spacer" ref={spacerRef} aria-hidden="true" />
            </>
          ) : (
            <div className="world-fallback">
              <section className="wf-section">
                <p className="chapter-eyebrow">You have entered Infinite Aura®</p>
                <h2>What you wear is only the beginning.</h2>
              </section>
              <section className="wf-section wf-section--garments" aria-label="Featured garments">
                <p className="chapter-eyebrow">Suspended in the architecture</p>
                <div className="garment-row">
                  {GARMENTS.map((p) => (
                    <a
                      key={p.id}
                      className="garment-vitrine garment-vitrine--static"
                      href={`#/product/${p.id}`}
                      aria-label={`View ${p.name} — ${p.collectionLabel}, ${p.category}`}
                    >
                      <span className="garment-vitrine__imgwrap">
                        <img src={p.image} alt={p.alt} loading="lazy" decoding="async" />
                      </span>
                      <span className="garment-vitrine__meta">
                        <span className="garment-vitrine__eyebrow">
                          {p.collectionLabel} · {p.category}
                        </span>
                        <span className="garment-vitrine__name">{p.name}</span>
                        <span className="garment-vitrine__cta">
                          View piece <ArrowRight size={14} aria-hidden />
                        </span>
                      </span>
                    </a>
                  ))}
                </div>
              </section>
              <section className="wf-section">
                <p className="chapter-eyebrow">The First Environment</p>
                <blockquote>“Not just what you wear. What you become.”</blockquote>
                <p className="chapter-copy">
                  Porcelain halls give way to shadow and stone. Every silhouette here is a
                  decision — the Infinite Aura world begins the moment you step through.
                </p>
              </section>
              <section className="wf-section">
                <p className="chapter-eyebrow">Beyond the frame — The Aura Shift</p>
                <h2>This is only the threshold.</h2>
                <nav className="collection-index collection-index--left" aria-label="Collections">
                  {COLLECTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => navigate(shopUrl({ collection: c.id }).replace('#', ''))}
                    >
                      <span className="collection-index__num">{c.index}</span>
                      <span className="collection-index__name">{c.name}</span>
                      <span className="collection-index__mood">{c.mood}</span>
                      <ArrowUpRight size={17} aria-hidden />
                    </button>
                  ))}
                </nav>
                <div className="chapter-actions">
                  <button type="button" className="btn btn--bone" onClick={() => navigate('/shop')}>
                    Shop Everything <ArrowUpRight size={16} />
                  </button>
                  <button type="button" className="btn btn--light-ghost" onClick={returnToPortal}>
                    <RotateCcw size={15} /> Return to the Portal
                  </button>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function WorldHud({
  bagCount,
  onBag,
  onExplore,
  onCollections,
  onAbout,
}: {
  bagCount: number;
  onBag: () => void;
  onExplore: () => void;
  onCollections: () => void;
  onAbout: () => void;
}) {
  return (
    <motion.header
      className="world-hud"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <button type="button" className="world-hud__brand" onClick={onExplore} aria-label="Infinite Aura — back to the start of the world">
        INFINITE&nbsp;AURA<sup>®</sup>
      </button>
      <nav className="world-hud__nav" aria-label="World">
        <button type="button" onClick={onExplore}>Explore</button>
        <button type="button" onClick={onCollections}>Collections</button>
        <button type="button" onClick={onAbout}>About</button>
        <button type="button" className="world-hud__bag" onClick={onBag} aria-label={`Shopping bag, ${bagCount} items`}>
          <ShoppingBag size={17} />
          <span>Bag</span>
          {bagCount > 0 && <span className="world-hud__count">{bagCount}</span>}
        </button>
      </nav>
    </motion.header>
  );
}

/** CSS-only sculptural portal used when WebGL is unavailable or motion is reduced. */
function CssPortal() {
  return (
    <div className="css-portal" aria-hidden="true">
      <div className="css-portal__floor" />
      <div className="css-portal__frame">
        <span className="seg seg--tl" />
        <span className="seg seg--top" />
        <span className="seg seg--tr" />
        <span className="seg seg--right" />
        <span className="seg seg--br" />
        <span className="seg seg--bottom" />
        <span className="seg seg--bl" />
        <span className="seg seg--left" />
        <span className="css-portal__void" />
        <span className="fin fin--a" />
        <span className="fin fin--b" />
      </div>
      <span className="css-portal__slab" />
    </div>
  );
}
