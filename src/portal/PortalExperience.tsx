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
import { inr } from '../utils/format';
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

/** Editorial focal points for the catalogue photography in the journey:
 *  the gym shot is full-body and the signet image is a flat-lay, so a
 *  centre crop loses the product — each print is cropped onto its subject. */
const GARMENT_FOCUS: [number, number][] = [
  [50, 36], // Eclipse Tee — torso
  [50, 26], // Pivot Compression Tee — head/shoulders
  [50, 40], // Raw Selvedge Jean — legs
  [42, 47], // Aura Signet Ring — the ring on silk
  [50, 50], // Infinite Cuban Chain — the chain
];
const GARMENT_HALF_W = [136, 118, 136, 152, 162];
const GARMENT_HALF_H = [219, 218, 226, 171, 171];
const easeInOut = (t: number) => t * t * (3 - 2 * t);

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
  const portalEnterRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PortalScene | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const arrivalUiRef = useRef<HTMLDivElement>(null);
  const garmentRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const attRef = useRef(0);
  const attPrevRef = useRef(0);
  const soundOnRef = useRef(false);
  const [destination, setDestination] = useState('02 · Discover Your Aura');
  const destRef = useRef('02 · Discover Your Aura');
  const phaseRef = useRef<Phase>('loading');
  const applyPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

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
        onReady: () => { if (phaseRef.current === 'loading') applyPhase('arrival'); },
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
          const halfW = (GARMENT_HALF_W[i] ?? 150) * it.scale;
          const halfH = (GARMENT_HALF_H[i] ?? 190) * it.scale;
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
      applyPhase('arrival');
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

  // ------------------------------------------------------------ the one journey (plain → crossing → chamber)
  // A single scroll owns the whole entrance. Approaching the plain,
  // passing beneath the fold, and standing in the chamber are one
  // continuous travel — the visitor's own scrolling is the locomotion,
  // so there is no button handoff and no watched animation.
  useEffect(() => {
    if (useFallback) return;
    let lenis: Lenis | null = null;
    let ctx: gsap.Context | undefined;
    const raf = requestAnimationFrame(() => {
      try {
        // One smoothing system only: Lenis damps wheel/keyboard input with
        // a frame-rate-independent lerp; touch stays native. (The old
        // duration easing plus GSAP scrub lag stacked two dampers, which
        // read as rubber-banding and delayed reversals.)
        lenis = new Lenis({ lerp: 0.09, smoothWheel: true, syncTouch: false, smoothKeyboard: true, wheelMultiplier: 1, touchMultiplier: 1.4 });
        lenisRef.current = lenis;
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (time: number) => lenis?.raf(time * 1000);
        gsap.ticker.add(tick);
        (lenis as unknown as { __tick?: (t: number) => void }).__tick = tick;
      } catch {
        lenis = null;
      }

      const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
      const seg0 = journeySegments();
      const fPre = seg0.pre / seg0.total;
      const fCrEnd = (seg0.pre + seg0.cr) / seg0.total;
      const P = (x: number) => x * fPre;

      const route = (y: number) => {
        const sc = sceneRef.current;
        if (!sc) return;
        const seg = journeySegments();
        if (y < seg.pre) {
          sc.setJourney(clamp01(y / seg.pre), 0, 0);
          if (phaseRef.current !== 'arrival') applyPhase('arrival');
        } else if (y < seg.pre + seg.cr) {
          const t = clamp01((y - seg.pre) / seg.cr);
          sc.setJourney(1, t, 0);
          if (progressRef.current) progressRef.current.style.transform = `scaleX(${t})`;
          if (phaseRef.current !== 'crossing') applyPhase('crossing');
        } else {
          const p = clamp01((y - seg.pre - seg.cr) / seg.wo);
          sc.setJourney(1, 1, p);
          if (phaseRef.current !== 'world') applyPhase('world');
          const d = destinationAt(p);
          if (d !== destRef.current) {
            destRef.current = d;
            setDestination(d);
          }
        }
      };

      ctx = gsap.context(() => {
        gsap.set(['.prelude-beat--one', '.prelude-beat--two'], { opacity: 0, y: 26 });
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: spacerRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => route(self.scroll()),
          },
        });
        // approach: the title falls away, two quiet beats pass, and the
        // arrival chrome dissolves as the fold takes over overhead
        tl.to('.arrival-title-wrap', { opacity: 0, y: -30, duration: 0.16 * fPre }, P(0.02))
          .to('.prelude-beat--one', { opacity: 1, y: 0, duration: 0.14 * fPre }, P(0.2))
          .to('.prelude-beat--one', { opacity: 0, y: -24, duration: 0.12 * fPre }, P(0.42))
          .to('.prelude-beat--two', { opacity: 1, y: 0, duration: 0.14 * fPre }, P(0.5))
          .to('.prelude-beat--two', { opacity: 0, y: -24, duration: 0.1 * fPre }, P(0.72))
          .to('.prelude-skip', { opacity: 0, duration: 0.08 * fPre }, P(0.88))
          .to('.prelude-hint', { opacity: 0, duration: 0.04 }, fPre + 0.015)
          .to(['.arrival-top', '.arrival-bottom', '.arrival-corner'], { opacity: 0, y: -12, duration: (fCrEnd - fPre) * 0.45 }, fPre + 0.02);
        route(window.scrollY);
      }, rootRef);
      ScrollTrigger.refresh();
    });
    const onResize = () => {
      const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
      ScrollTrigger.refresh();
      const sc = sceneRef.current;
      if (!sc) return;
      const seg = journeySegments();
      const y = window.scrollY;
      if (y < seg.pre) sc.setJourney(clamp01(y / seg.pre), 0, 0);
      else if (y < seg.pre + seg.cr) sc.setJourney(1, clamp01((y - seg.pre) / seg.cr), 0);
      else sc.setJourney(1, 1, clamp01((y - seg.pre - seg.cr) / seg.wo));
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
      ctx?.revert();
      if (lenis) {
        const tick = (lenis as unknown as { __tick?: (t: number) => void }).__tick;
        if (tick) gsap.ticker.remove(tick);
        lenis.destroy();
        if (lenisRef.current === lenis) lenisRef.current = null;
      }
    };
  }, [useFallback]);

  // chamber typography — created only when the world is entered, scrubbed
  // over the final segment of the same scroll
  useEffect(() => {
    if (phase !== 'world' || useFallback) return;
    let ctx: gsap.Context | undefined;
    const raf = requestAnimationFrame(() => {
      ctx = gsap.context(() => {
        const chE = '.story-chapter--express';
        const chD = '.story-chapter--define';
        const chO = '.story-chapter--own';
        const chP = '.story-chapter--possibilities';
        const ch3 = '.chapter--three';
        const hint = '.scroll-hint';
        gsap.set([chE, chD, chO, chP, ch3], { autoAlpha: 0, y: 56 });
        gsap.set(chO, { xPercent: -50 });
        gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: spacerRef.current,
            start: () => {
              const seg = journeySegments();
              return seg.pre + seg.cr;
            },
            end: 'bottom bottom',
            scrub: true,
          },
        })
          .to(hint, { autoAlpha: 0, duration: 0.06 }, 0)
          .fromTo(chE, { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.08 }, 0.08)
          .to(chE, { autoAlpha: 0, y: -28, duration: 0.06 }, 0.28)
          .fromTo(chD, { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.08 }, 0.34)
          .to(chD, { autoAlpha: 0, y: -28, duration: 0.06 }, 0.48)
          .fromTo(chO, { autoAlpha: 0, y: 44 }, { autoAlpha: 1, y: 0, duration: 0.08 }, 0.58)
          .to(chO, { autoAlpha: 0, y: -30, duration: 0.06 }, 0.76)
          .fromTo(chP, { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.07 }, 0.78)
          .to(chP, { autoAlpha: 0, y: -24, duration: 0.05 }, 0.9)
          .fromTo(ch3, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.1 }, 0.88);
      }, rootRef);
      ScrollTrigger.refresh();
    });
    return () => {
      cancelAnimationFrame(raf);
      ctx?.revert();
    };
  }, [phase, useFallback]);

  const skipJourney = useCallback(() => {
    const seg = journeySegments();
    const y = seg.pre + seg.cr;
    if (lenisRef.current) lenisRef.current.scrollTo(y, { duration: 1.8, easing: easeInOut });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  const jumpToJourney = useCallback((p: number) => {
    const seg = journeySegments();
    const y = seg.pre + seg.cr + p * seg.wo;
    if (lenisRef.current) lenisRef.current.scrollTo(y, { duration: 1.8, easing: easeInOut });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  // fallback only: without WebGL there is no scroll journey to walk,
  // so the explicit button remains the way in (reduced-motion path)
  const enterWorld = useCallback(() => {
    window.scrollTo(0, 0);
    applyPhase('world');
  }, [applyPhase]);

  const startCrossing = useCallback(() => {
    enterWorld();
  }, [enterWorld]);

  const skipCrossing = useCallback(() => {
    jumpToJourney(0);
  }, [jumpToJourney]);

  const returnToPortal = useCallback(() => {
    if (useFallback) {
      window.scrollTo(0, 0);
      applyPhase('arrival');
      return;
    }
    // scroll back through the chamber and the crossing — the routing
    // unwinds every system in reverse, no reset snap
    if (lenisRef.current) lenisRef.current.scrollTo(0, { duration: 2.4, easing: easeInOut });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [useFallback, applyPhase]);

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
              <p className="arrival-eyebrow">Chapter 01 — The Aura Within</p>
              <h1 aria-label="Infinite Aura">
                <span className="mask-line"><span className="mask-line__inner d1">INFINITE</span></span>
                <span className="mask-line"><span className="mask-line__inner d2">AURA<sup>®</sup></span></span>
              </h1>
              <p className="arrival-tag">Your presence begins before a word is spoken.</p>
            </div>
          </div>

          {!useFallback && (
            <>
              <p className="prelude-beat prelude-beat--one">Discover your aura.</p>
              <p className="prelude-beat prelude-beat--two">There is more to your style than what you already know.</p>
              <p className="prelude-hint" aria-hidden="true">
                Scroll to begin <span className="prelude-hint__line" />
              </p>
              <button type="button" className="prelude-skip" onClick={skipJourney}>
                Skip the journey <ArrowRight size={13} aria-hidden />
              </button>
            </>
          )}

          {useFallback ? (
            <div className="portal-enter" ref={portalEnterRef}>
              <p className="arrival-enter__hint">Enter the infinite</p>
              <button
                type="button"
                className="enter-btn"
                onClick={startCrossing}
                aria-label="Enter Infinite Aura — pass beneath the fold"
              >
                <span>Enter</span>
                <ArrowRight size={20} aria-hidden />
              </button>
              <a className="arrival-skip" href="#/shop">
                Skip to shopping <ArrowRight size={13} aria-hidden />
              </a>
            </div>
          ) : (
            <div className="portal-enter portal-enter--skip">
              <a className="arrival-skip" href="#/shop">
                Skip to shopping <ArrowRight size={13} aria-hidden />
              </a>
            </div>
          )}

          <p className="arrival-corner arrival-corner--l" aria-hidden="true">THE FOLD — 001</p>
          <p className="arrival-corner arrival-corner--r" aria-hidden="true">8.5241° N / 76.9366° E</p>
        </div>
      )}

      {/* THE ONE JOURNEY — a single scroll: plain, crossing, chamber */}
      {!useFallback && <div className="journey-spacer" ref={spacerRef} aria-hidden="true" />}

      {/* CROSSING UI */}
      {phase === 'crossing' && (
        <div className="crossing-ui">
          <p className="crossing-caption" aria-hidden="true">02 · Discover Your Aura</p>
          <div className="crossing-track" aria-hidden="true">
            <div className="crossing-fill" ref={progressRef} />
          </div>
          <button type="button" className="skip-btn" onClick={skipCrossing}>
            Skip the crossing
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
                <p className="story-chapter story-chapter--express" aria-hidden="true">
                  <span className="story-eyebrow">03 — Express Yourself</span>
                  <span className="story-line">Your style. Your choices. Your expression.</span>
                </p>
                <p className="story-chapter story-chapter--define" aria-hidden="true">
                  <span className="story-eyebrow">04 — Define Your Presence</span>
                  <span className="story-line">Wear what feels like you. Carry it with confidence.</span>
                </p>
                <p className="story-chapter story-chapter--own" aria-hidden="true">
                  <span className="story-eyebrow">05 — Own Your Aura</span>
                  <span className="story-line">Confidence isn’t borrowed. It’s carried.</span>
                </p>
                <p className="story-chapter story-chapter--possibilities" aria-hidden="true">
                  <span className="story-eyebrow">06 — Infinite Possibilities</span>
                  <span className="story-line">There is no single way to be you.</span>
                </p>

                <section className="chapter chapter--three">
                  <p className="chapter-eyebrow">07 — Infinite Aura®</p>
                  <p className="chapter-quote">
                    Not just what you wear. <em>What you become.</em>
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
                      Explore the collection <ArrowUpRight size={16} />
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
                  className={`garment-vitrine garment-vitrine--g${i}${i === 0 ? ' garment-vitrine--discovery' : ''}`}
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
                    <img
                      src={p.image}
                      alt={p.alt}
                      loading="lazy"
                      decoding="async"
                      style={{ objectPosition: `${GARMENT_FOCUS[i]?.[0] ?? 50}% ${GARMENT_FOCUS[i]?.[1] ?? 50}%` }}
                    />
                    <span className="garment-vitrine__beam" aria-hidden="true" />
                  </span>
                  <span className="garment-vitrine__meta">
                    <span className="garment-vitrine__top">
                      <span className="garment-vitrine__index">0{i + 1}</span>
                      <span className="garment-vitrine__eyebrow">
                        {p.collectionLabel} · {p.category}
                      </span>
                    </span>
                    <span className="garment-vitrine__name">{p.name}</span>
                    <span className="garment-vitrine__row">
                      <span className="garment-vitrine__price">{inr(p.price)}</span>
                      <span className="garment-vitrine__cta">
                        View piece <ArrowRight size={14} aria-hidden />
                      </span>
                    </span>
                  </span>
                </a>
              ))}
              </div>
              <p className="scroll-hint" aria-hidden="true">
                Scroll to travel <span className="scroll-hint__line" />
              </p>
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
                  {GARMENTS.map((p, i) => (
                    <a
                      key={p.id}
                      className={`garment-vitrine garment-vitrine--g${i} garment-vitrine--static`}
                      href={`#/product/${p.id}`}
                      aria-label={`View ${p.name} — ${p.collectionLabel}, ${p.category}`}
                    >
                      <span className="garment-vitrine__imgwrap">
                        <img
                          src={p.image}
                          alt={p.alt}
                          loading="lazy"
                          decoding="async"
                          style={{ objectPosition: `${GARMENT_FOCUS[i]?.[0] ?? 50}% ${GARMENT_FOCUS[i]?.[1] ?? 50}%` }}
                        />
                      </span>
                      <span className="garment-vitrine__meta">
                        <span className="garment-vitrine__top">
                          <span className="garment-vitrine__index">0{i + 1}</span>
                          <span className="garment-vitrine__eyebrow">
                            {p.collectionLabel} · {p.category}
                          </span>
                        </span>
                        <span className="garment-vitrine__name">{p.name}</span>
                        <span className="garment-vitrine__row">
                          <span className="garment-vitrine__price">{inr(p.price)}</span>
                          <span className="garment-vitrine__cta">
                            View piece <ArrowRight size={14} aria-hidden />
                          </span>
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
  { index: '01', label: 'The Aura Within', sub: 'Return to the beginning', p: null },
  { index: '02', label: 'Discover Your Aura', sub: 'The winding approach', p: 0.04 },
  { index: '03', label: 'Express Yourself', sub: 'First garments, close', p: 0.16 },
  { index: '04', label: 'Define Your Presence', sub: 'Silhouettes in sequence', p: 0.42 },
  { index: '05', label: 'Own Your Aura', sub: 'The emotional peak', p: 0.66 },
  { index: '06', label: 'Infinite Possibilities', sub: 'Accessories and openness', p: 0.82 },
  { index: '07', label: 'Infinite Aura', sub: 'The complete collection', p: 0.97 },
];

function journeySegments() {
  const isMob = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
  const vh = window.innerHeight / 100;
  const pre = ((isMob ? 340 : 300) - 100) * vh;
  const cr = (isMob ? 200 : 170) * vh;
  const wo = 420 * vh;
  return { pre, cr, wo, total: pre + cr + wo };
}

function destinationAt(p: number) {
  if (p < 0.1) return '02 · Discover Your Aura';
  if (p < 0.36) return '03 · Express Yourself';
  if (p < 0.58) return '04 · Define Your Presence';
  if (p < 0.76) return '05 · Own Your Aura';
  if (p < 0.9) return '06 · Infinite Possibilities';
  return '07 · Infinite Aura®';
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
