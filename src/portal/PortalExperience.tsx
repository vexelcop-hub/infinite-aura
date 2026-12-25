import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, ArrowUpRight, RotateCcw, ShoppingBag, Volume2, VolumeX } from 'lucide-react';
import { PortalScene } from './PortalScene';
import { useCart } from '../context/CartContext';
import { PRODUCTS, COLLECTIONS } from '../data/products';
import { navigate, shopUrl } from '../utils/router';
import './portal.css';

gsap.registerPlugin(ScrollTrigger);

/** Featured garment discoveries, in journey order. Order matches
 *  PortalScene's garment anchors along the fold. */
const GARMENT_IDS = [
  'eclipse-oversized-tee', // The Form — valley one
  'pivot-compression-tee', // The Movement — pleat zone
  'raw-selvedge-baggy-jean', // The Form — valley two
  'aura-signet-ring', // The Details — valley three recess
  'infinite-cuban-chain', // The Details — valley three
];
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
  const preludeSpacerRef = useRef<HTMLDivElement>(null);
  const portalEnterRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PortalScene | null>(null);
  const crossTweenRef = useRef<gsap.core.Tween | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const skipBtnRef = useRef<HTMLButtonElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const arrivalUiRef = useRef<HTMLDivElement>(null);
  const garmentRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const attRef = useRef(0);
  const attPrevRef = useRef(0);
  const soundOnRef = useRef(false);
  const [destination, setDestination] = useState('02 · The Passage');
  const destRef = useRef('02 · The Passage');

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
  const audioRef = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const toggleSound = useCallback(() => {
    try {
      if (!audioRef.current) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const actx = new AC();
        const gain = actx.createGain();
        gain.gain.value = 0;
        gain.connect(actx.destination);
        const len = actx.sampleRate * 4;
        const buf = actx.createBuffer(1, len, actx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.2;
        }
        const src = actx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const lp = actx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        const noiseGain = actx.createGain();
        noiseGain.gain.value = 0.5;
        src.connect(lp).connect(noiseGain).connect(gain);
        src.start();
        const osc = actx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 55;
        const oscGain = actx.createGain();
        oscGain.gain.value = 0.06;
        osc.connect(oscGain).connect(gain);
        osc.start();
        const lfo = actx.createOscillator();
        lfo.frequency.value = 0.07;
        const lfoGain = actx.createGain();
        lfoGain.gain.value = 140;
        lfo.connect(lfoGain).connect(lp.frequency);
        lfo.start();
        audioRef.current = { ctx: actx, gain };
      }
      const a = audioRef.current;
      if (a.ctx.state === 'suspended') void a.ctx.resume();
      const now = a.ctx.currentTime;
      a.gain.gain.cancelScheduledValues(now);
      a.gain.gain.setTargetAtTime(soundOn ? 0 : 0.055, now, 0.8);
      soundOnRef.current = !soundOn;
      setSoundOn(!soundOn);
    } catch {
      setSoundOn(false);
    }
  }, [soundOn]);
  useEffect(() => () => { void audioRef.current?.ctx.close().catch(() => undefined); }, []);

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
          // Lying in the fold → rising upright as you arrive alongside it.
          el.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%) rotateX(${it.tiltX.toFixed(1)}deg) rotateY(${it.tiltY.toFixed(1)}deg) scale(${it.scale})`;
          el.style.opacity = String(it.opacity);
          el.style.setProperty('--rise', it.rise.toFixed(3));
          if (i === 0) {
            el.style.setProperty('--att', it.attention.toFixed(3));
            attRef.current = it.attention;
            const prevAtt = attPrevRef.current;
            attPrevRef.current = it.attention;
            // the world notices back: a soft swell as the garment wakes
            if (prevAtt < 0.55 && it.attention >= 0.55 && soundOnRef.current && audioRef.current) {
              const actx = audioRef.current;
              const now = actx.ctx.currentTime;
              actx.gain.gain.cancelScheduledValues(now);
              actx.gain.gain.setTargetAtTime(0.09, now, 0.4);
              actx.gain.gain.setTargetAtTime(0.055, now + 1.6, 1.2);
            }
          }
          el.style.pointerEvents = it.opacity > (i === 0 ? 0.4 : 0.55) ? 'auto' : 'none';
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

  // ------------------------------------------------------------ prelude journey (arrival scroll)
  useEffect(() => {
    if (phase !== 'arrival' || useFallback) return;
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
      } catch { lenis = null; }
      ctx = gsap.context(() => {
        gsap.set(['.prelude-beat--one', '.prelude-beat--two', '.portal-enter'], { opacity: 0, y: 26 });
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: preludeSpacerRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.5,
            onUpdate: (self) => {
              sceneRef.current?.setPrelude(self.progress);
              if (portalEnterRef.current) {
                const on = self.progress > 0.8;
                portalEnterRef.current.style.pointerEvents = on ? 'auto' : 'none';
                portalEnterRef.current.style.visibility = on ? 'visible' : 'hidden';
              }
            },
          },
        });
        tl.to('.prelude-hint', { opacity: 0, duration: 0.07 }, 0)
          .to('.arrival-title-wrap', { opacity: 0, y: -30, duration: 0.16 }, 0.02)
          .to('.prelude-beat--one', { opacity: 1, y: 0, duration: 0.14 }, 0.2)
          .to('.prelude-beat--one', { opacity: 0, y: -24, duration: 0.12 }, 0.42)
          .to('.prelude-beat--two', { opacity: 1, y: 0, duration: 0.14 }, 0.5)
          .to('.prelude-beat--two', { opacity: 0, y: -24, duration: 0.1 }, 0.72)
          .to('.prelude-skip', { opacity: 0, duration: 0.08 }, 0.74)
          .to('.portal-enter', { opacity: 1, y: 0, duration: 0.14 }, 0.82);
        sceneRef.current?.setPrelude(0);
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
        if (lenisRef.current === lenis) lenisRef.current = null;
      }
    };
  }, [phase, useFallback]);

  const skipJourney = useCallback(() => {
    const target = preludeSpacerRef.current
      ? preludeSpacerRef.current.offsetTop + preludeSpacerRef.current.offsetHeight - window.innerHeight
      : 0;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { duration: 1.4 });
    else window.scrollTo({ top: target, behavior: 'smooth' });
  }, []);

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
        // Two typographic beats only — the world does the talking.
        const ch1 = '.chapter--one';
        const ch2 = '.chapter--two';
        const ch3 = '.chapter--three';
        const hint = '.scroll-hint';
        gsap.set([ch2, ch3], { opacity: 0, y: 70 });
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: spacerRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.6,
            onUpdate: (self) => {
              sceneRef.current?.setWorldProgress(self.progress);
              const d = destinationAt(self.progress);
              if (d !== destRef.current) {
                destRef.current = d;
                setDestination(d);
              }
            },
          },
        });
        tl.to(hint, { opacity: 0, duration: 0.06 }, 0)
          .to(ch1, { opacity: 0, y: -60, duration: 0.16 }, 0.03)
          .fromTo(ch2, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.14 }, 0.3)
          .to(ch2, { opacity: 0, y: -40, duration: 0.12 }, 0.52)
          .to(ch3, { opacity: 1, y: 0, duration: 0.2 }, 0.72);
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

  const jumpToJourney = useCallback((p: number) => {
    const el = spacerRef.current;
    if (!el) return;
    const max = el.offsetHeight - window.innerHeight;
    const y = el.offsetTop + p * Math.max(0, max);
    if (lenisRef.current) lenisRef.current.scrollTo(y, { duration: 1.8 });
    else window.scrollTo({ top: y, behavior: 'smooth' });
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
            <nav className="arrival-top__nav" aria-label="Arrival">
              <a className="arrival-top-link" href="#/shop">Shop</a>
              <a className="arrival-top-link" href="#/story">About</a>
              <button type="button" className="arrival-top-link" onClick={openCart} aria-label={`Shopping bag, ${count} items`}>
                Bag{count > 0 ? ` (${count})` : ''}
              </button>
              <button
                type="button"
                className={`arrival-top-link sound-toggle ${soundOn ? 'sound-toggle--on' : ''}`}
                onClick={toggleSound}
                aria-pressed={soundOn}
                aria-label={soundOn ? 'Mute ambient sound' : 'Play ambient sound'}
              >
                {soundOn ? <Volume2 size={14} aria-hidden /> : <VolumeX size={14} aria-hidden />}
                <span>Sound</span>
              </button>
              <span className="arrival-note">An endless approach</span>
            </nav>
          </header>

          <div className="arrival-bottom">
            <div className="arrival-title arrival-title-wrap">
              <p className="arrival-eyebrow">Stillness</p>
              <h1 aria-label="Infinite Aura">
                <span className="mask-line"><span className="mask-line__inner d1">INFINITE</span></span>
                <span className="mask-line"><span className="mask-line__inner d2">AURA<sup>®</sup></span></span>
              </h1>
              <p className="arrival-tag">The art of dressing is the new aura.</p>
            </div>
          </div>

          {!useFallback && (
            <>
              <p className="prelude-beat prelude-beat--one">Somewhere beyond the familiar.</p>
              <p className="prelude-beat prelude-beat--two">Something is taking shape.</p>
              <p className="prelude-hint" aria-hidden="true">
                Scroll to begin <span className="prelude-hint__line" />
              </p>
              <button type="button" className="prelude-skip" onClick={skipJourney}>
                Skip the journey <ArrowRight size={13} aria-hidden />
              </button>
            </>
          )}

          <div
            className="portal-enter"
            ref={portalEnterRef}
            style={useFallback ? { opacity: 1 } : { opacity: 0, pointerEvents: 'none', visibility: 'hidden' }}
          >
            <p className="arrival-enter__hint">Enter the infinite</p>
            <button
              type="button"
              className="enter-btn"
              onClick={startCrossing}
              disabled={phase === 'crossing'}
              aria-label="Enter Infinite Aura — pass beneath the fold"
            >
              <span>Enter</span>
              <ArrowRight size={20} aria-hidden />
            </button>
            <a className="arrival-skip" href="#/shop">
              Skip to shopping <ArrowRight size={13} aria-hidden />
            </a>
          </div>

          <p className="arrival-corner arrival-corner--l" aria-hidden="true">THE FOLD — 001</p>
          <p className="arrival-corner arrival-corner--r" aria-hidden="true">8.5241° N / 76.9366° E</p>
        </div>
      )}

      {/* PRELUDE SCROLL SPACE (the endless approach) */}
      {phase === 'arrival' && !useFallback && (
        <div className="prelude-spacer" ref={preludeSpacerRef} aria-hidden="true" />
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
            soundOn={soundOn}
            onToggleSound={toggleSound}
            bagCount={count}
            onBag={openCart}
            destination={destination}
            onJump={jumpToJourney}
            onOrigin={returnToPortal}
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

                <p className="chapter chapter--two" aria-hidden="true">
                  Not just what you wear.
                </p>

                <section className="chapter chapter--three">
                  <p className="chapter-eyebrow">Beyond the fold — The Aura Shift</p>
                  <p className="chapter-quote">
                    What you <em>become.</em>
                  </p>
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
              {/* Garment vitrines — projected onto the fold by PortalScene */}
              <div className="garment-layer" aria-hidden={false}>
              {GARMENTS.map((p, i) => (
                <a
                  key={p.id}
                  ref={(el) => {
                    garmentRefs.current[i] = el;
                  }}
                  className={i === 0 ? 'garment-vitrine garment-vitrine--discovery' : 'garment-vitrine'}
                  href={`#/product/${p.id}`}
                  onFocus={() => { if (i === 0) sceneRef.current?.setDiscoveryFocus(true); }}
                  onBlur={() => { if (i === 0) sceneRef.current?.setDiscoveryFocus(false); }}
                  onMouseEnter={() => { if (i === 0) sceneRef.current?.setDiscoveryFocus(true); }}
                  onMouseLeave={() => { if (i === 0) sceneRef.current?.setDiscoveryFocus(false); }}
                  onClick={(e) => {
                    if (i === 0 && e.detail > 0 && attRef.current < 0.6) {
                      e.preventDefault();
                      sceneRef.current?.setDiscoveryFocus(true);
                    }
                  }}
                  aria-label={`View ${p.name} — ${p.collectionLabel}, ${p.category}`}
                  style={{ opacity: 0, visibility: 'hidden' }}
                >
                  <span className="garment-vitrine__imgwrap">
                    <img src={p.image} alt={p.alt} loading="lazy" decoding="async" />
                    <span className="garment-vitrine__beam" aria-hidden="true" />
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

const DESTINATIONS: { index: string; label: string; sub: string; p: number | null }[] = [
  { index: '01', label: 'The Origin', sub: 'Return to the beginning', p: null },
  { index: '02', label: 'The Passage', sub: 'Beneath the fold', p: 0.04 },
  { index: '03', label: 'The Form', sub: 'Garments resting in the valleys', p: 0.3 },
  { index: '04', label: 'The Movement', sub: 'Pleated tension', p: 0.5 },
  { index: '05', label: 'The Details', sub: 'Accessories, close and quiet', p: 0.82 },
  { index: '06', label: 'The Infinite', sub: 'The collections', p: 0.97 },
];

function destinationAt(p: number) {
  if (p < 0.1) return '02 · The Passage';
  if (p < 0.36) return '03 · The Form';
  if (p < 0.54) return '04 · The Movement';
  if (p < 0.74) return '03 · The Form';
  if (p < 0.9) return '05 · The Details';
  return '06 · The Infinite';
}

function WorldHud({
  destination,
  onJump,
  onOrigin,
  soundOn,
  onToggleSound,
  bagCount,
  onBag,
  onCollections,
  onAbout,
}: {
  destination: string;
  onJump: (p: number) => void;
  onOrigin: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  bagCount: number;
  onBag: () => void;
  onCollections: () => void;
  onAbout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open ]);

  const choose = (p: number | null) => {
    setOpen(false);
    if (p === null) onOrigin();
    else onJump(p);
  };

  return (
    <motion.header
      className="world-hud"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <button type="button" className="world-hud__brand" onClick={onOrigin} aria-label="Infinite Aura — return to The Origin">
        INFINITE&nbsp;AURA<sup>®</sup>
      </button>
      <p className="world-hud__dest" aria-live="polite">{destination}</p>
      <nav className="world-hud__nav" aria-label="World">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="true">Explore</button>
        <a className="world-hud__link" href="#/shop">Shop</a>
        <button type="button" onClick={onCollections}>Collections</button>
        <button type="button" onClick={onAbout}>About</button>
        <button type="button" onClick={onToggleSound} aria-pressed={soundOn} aria-label={soundOn ? 'Mute ambient sound' : 'Play ambient sound'}>
          {soundOn ? <Volume2 size={16} aria-hidden /> : <VolumeX size={16} aria-hidden />}
        </button>
        <button type="button" className="world-hud__bag" onClick={onBag} aria-label={`Shopping bag, ${bagCount} items`}>
          <ShoppingBag size={17} />
          <span>Bag</span>
          {bagCount > 0 && <span className="world-hud__count">{bagCount}</span>}
        </button>
      </nav>
      {open && (
        <div className="world-explore" ref={menuRef} aria-label="Explore the world">
          {DESTINATIONS.map((d) => (
            <button key={d.label} type="button" className="world-explore__item" onClick={() => choose(d.p)}>
              <span className="world-explore__index">{d.index}</span>
              <span className="world-explore__meta">
                <span className="world-explore__label">{d.label}</span>
                <span className="world-explore__sub">{d.sub}</span>
              </span>
            </button>
          ))}
          <a className="world-explore__shop" href="#/shop">
            Shop Everything <ArrowRight size={13} aria-hidden />
          </a>
        </div>
      )}
    </motion.header>
  );
}

/** CSS-only Fold used when WebGL is unavailable or motion is reduced:
 *  one porcelain plane rising from the left, folding overhead, its soft-black
 *  underside and diagonal crease catching a single line of light. */
function CssPortal() {
  return (
    <div className="css-fold" aria-hidden="true">
      <span className="css-fold__canopy" />
      <span className="css-fold__crease" />
      <span className="css-fold__ground" />
      <span className="css-fold__ridge" />
    </div>
  );
}
