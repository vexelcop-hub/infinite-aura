import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ArrowUpRight, RotateCcw, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { COLLECTIONS, PRODUCTS } from '../data/products';
import { LineReveal, Reveal } from '../components/Reveal';
import { ProductCard } from '../components/ProductCard';
import { Newsletter } from '../components/Newsletter';
import { navigate, shopUrl } from '../utils/router';

gsap.registerPlugin(ScrollTrigger);

export function Home() {
  const heroImg = useRef<HTMLImageElement>(null);
  const campaignBg = useRef<HTMLDivElement>(null);
  const manifestoImg = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      if (heroImg.current) {
        gsap.fromTo(
          heroImg.current,
          { yPercent: -6 },
          {
            yPercent: 6,
            ease: 'none',
            scrollTrigger: { trigger: heroImg.current.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        );
      }
      if (campaignBg.current) {
        gsap.fromTo(
          campaignBg.current,
          { yPercent: -10 },
          {
            yPercent: 10,
            ease: 'none',
            scrollTrigger: { trigger: '.campaign', start: 'top bottom', end: 'bottom top', scrub: true },
          },
        );
      }
      if (manifestoImg.current) {
        gsap.fromTo(
          manifestoImg.current,
          { yPercent: -7 },
          {
            yPercent: 3,
            ease: 'none',
            scrollTrigger: { trigger: manifestoImg.current.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        );
      }
    });
    return () => ctx.revert();
  }, []);

  const featured = PRODUCTS.filter((p) => p.featured).slice(0, 8);

  return (
    <main>
      {/* ---------- HERO ---------- */}
      <section className="hero" aria-label="Infinite Aura hero">
        <div className="hero__copy">
          <Reveal y={16}>
            <p className="eyebrow hero__kicker">Season 001 — The Aura Shift · India</p>
          </Reveal>
          <h1>
            <LineReveal>Wear your</LineReveal>
            <LineReveal delay={0.08}>
              <span className="hollow">Infinite</span>
            </LineReveal>
            <LineReveal delay={0.16}>
              <span className="aura-word">Aura</span>
              <sup style={{ fontSize: '0.28em', WebkitTextStroke: '0px', color: 'var(--obsidian)' }}>®</sup>
            </LineReveal>
          </h1>
          <Reveal delay={0.25}>
            <p className="hero__tag">The art of dressing is the new aura.</p>
            <p className="hero__sub">
              Luxury restraint meets streetwear energy — heavyweight tees, raw denim, gym
              culture essentials and accessories with intent. Designed in India, worn everywhere.
            </p>
          </Reveal>
          <Reveal delay={0.35}>
            <div className="hero__ctas">
              <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
                Shop the Drop <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => navigate('/story')}
              >
                Our Story
              </button>
            </div>
          </Reveal>
          <Reveal delay={0.45}>
            <div className="hero__meta" aria-label="Brand highlights">
              <div>
                <strong>16</strong>
                <span>Signature pieces</span>
              </div>
              <div>
                <strong>4.8★</strong>
                <span>2,900+ reviews</span>
              </div>
              <div>
                <strong>48h</strong>
                <span>Dispatch, Mumbai</span>
              </div>
            </div>
          </Reveal>
        </div>

        <Reveal y={36} delay={0.15} className="hero__media-wrap">
          <div className="hero__media">
            <img
              ref={heroImg}
              src="/images/hero.jpg"
              alt="Two models in oversized obsidian and olive outfits in a sunlit concrete space"
              fetchPriority="high"
            />
            <p className="hero__caption">Campaign 001 — Concrete Shadows</p>
          </div>
          <span className="hero__badge">New Season · Live Now</span>
        </Reveal>

        <p className="hero__scroll" aria-hidden="true">
          Scroll <span className="scroll-line" />
        </p>
      </section>

      {/* ---------- MARQUEE ---------- */}
      <div className="marquee" aria-hidden="true">
        <div className="marquee__track">
          {[0, 1].map((n) => (
            <span key={n}>
              The art of dressing is the new aura <i>✦</i> Infinite Aura® <i>✦</i> Season 001
              — The Aura Shift <i>✦</i> Free shipping over ₹4,999 <i>✦</i>
            </span>
          ))}
        </div>
      </div>

      {/* ---------- MANIFESTO ---------- */}
      <section className="section" aria-labelledby="manifesto-title">
        <div className="wrap manifesto">
          <Reveal>
            <figure className="manifesto__img">
              <img
                ref={manifestoImg}
                src="/images/story-portrait.jpg"
                alt="Black and white editorial portrait of a model in dark tailored layers"
                loading="lazy"
              />
              <figcaption>Editorial 001 — Structure &amp; Shadow</figcaption>
            </figure>
          </Reveal>
          <div className="manifesto__text">
            <Reveal>
              <p className="eyebrow eyebrow--olive">The Philosophy</p>
              <h2 id="manifesto-title" className="sr-only">
                The Infinite Aura philosophy
              </h2>
              <p className="lead">
                Aura is not what you wear. It’s the <em>decision</em> behind it — repeated
                daily, until it becomes identity.
              </p>
              <p className="body-copy">
                Infinite Aura® is a premium independent label for people who dress with intent.
                We build obsessively in heavyweight fabrics, honest denim and matte metals —
                pieces that hold their shape, earn their fade and outlast trends. No logos
                screaming. No seasons disposable. Just the quiet confidence of well-made things.
              </p>
            </Reveal>
            <Reveal delay={0.12}>
              <div className="manifesto__values">
                <div>
                  <strong>Heavyweight or nothing</strong>
                  <p>240 GSM tees, 450 GSM fleece, 13.5 oz selvedge. Fabric first, always.</p>
                </div>
                <div>
                  <strong>Designed, not printed</strong>
                  <p>Silhouettes first. Graphics whisper — they never shout.</p>
                </div>
                <div>
                  <strong>Honest pricing</strong>
                  <p>Premium materials without the department-store markup theatre.</p>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- THE AURA SHIFT ---------- */}
      <section className="section shift" id="collections" aria-labelledby="collections-title">
        <div className="wrap">
          <div className="section-head">
            <div>
              <Reveal>
                <p className="eyebrow eyebrow--light">Collection-discovery concept</p>
                <h2 id="collections-title">
                  <LineReveal>The Aura</LineReveal>
                  <LineReveal delay={0.08}>
                    <span className="thin">Shift</span>
                  </LineReveal>
                </h2>
              </Reveal>
            </div>
            <Reveal delay={0.15}>
              <p className="shift-intro">
                Four moods, one identity. Shift your aura between street energy, athletic force,
                raw denim honesty and refined detail — without ever leaving the brand.
              </p>
            </Reveal>
          </div>

          <div className="shift-grid">
            {COLLECTIONS.map((c, i) => (
              <Reveal key={c.id} delay={i * 0.06} className={undefined}>
                <button
                  type="button"
                  className={`shift-card shift-card--${c.id === 'denim' ? 'denim' : c.id}`}
                  style={{ display: 'block' }}
                  onClick={() => navigate(shopUrl({ collection: c.id }).replace('#', ''))}
                  aria-label={`Explore the ${c.name} collection`}
                >
                  <img src={c.image} alt={c.alt} loading="lazy" decoding="async" />
                  <span className="shift-card__body">
                    <span className="shift-card__index">
                      {c.index} — <span className="shift-card__mood">{c.mood}</span>
                      <span className="go">
                        <ArrowUpRight size={17} />
                      </span>
                    </span>
                    <h3>{c.name}</h3>
                    <p>{c.description}</p>
                  </span>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- FEATURED ---------- */}
      <section className="section" aria-labelledby="featured-title">
        <div className="wrap">
          <div className="section-head">
            <div>
              <Reveal>
                <p className="eyebrow eyebrow--olive">Featured — Season 001</p>
                <h2 id="featured-title">
                  <LineReveal>Icons of the</LineReveal>
                  <LineReveal delay={0.08}>
                    <span className="thin">Shift</span>
                  </LineReveal>
                </h2>
              </Reveal>
            </div>
            <Reveal delay={0.1}>
              <button type="button" className="btn btn--ghost" onClick={() => navigate('/shop')}>
                Shop All <ArrowRight size={16} />
              </button>
            </Reveal>
          </div>
          <div className="grid-products featured-grid">
            {featured.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- CAMPAIGN ---------- */}
      <section className="campaign" aria-label="Infinite Aura campaign">
        <div className="campaign__bg" ref={campaignBg}>
          <img src="/images/campaign.jpg" alt="Four models walking through a shadowed concrete colonnade in a beam of light" loading="lazy" />
        </div>
        <div className="campaign__inner">
          <Reveal>
            <p className="eyebrow eyebrow--light">Campaign 001 — Concrete Shadows</p>
            <h2>
              <LineReveal>Shift the</LineReveal>
              <LineReveal delay={0.1}>
                <span className="hollow">Aura.</span>
              </LineReveal>
            </h2>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="campaign__row">
              <p className="campaign__copy">
                Shot across brutalist concrete and god-light, Campaign 001 is about the moment
                before you walk in — when the outfit decides the room. Four moods. One aura.
                Infinite ways to wear it.
              </p>
              <button
                type="button"
                className="btn btn--bone"
                onClick={() => navigate(shopUrl({ category: 'T-Shirts' }).replace('#', ''))}
              >
                Shop the Campaign <ArrowRight size={16} />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- PERKS ---------- */}
      <section className="perks wrap" aria-label="Shipping and returns">
        <div className="perk">
          <Truck size={24} strokeWidth={1.5} />
          <strong>Free shipping ₹4,999+</strong>
          <p>Pan-India delivery in 3–5 days. ₹149 flat below the threshold.</p>
        </div>
        <div className="perk">
          <RotateCcw size={24} strokeWidth={1.5} />
          <strong>7-day easy returns</strong>
          <p>Size not right? Exchange or refund within 7 days, no questions drama.</p>
        </div>
        <div className="perk">
          <ShieldCheck size={24} strokeWidth={1.5} />
          <strong>Secure checkout</strong>
          <p>UPI, cards &amp; cash on delivery. Razorpay payments arriving with our backend launch.</p>
        </div>
        <div className="perk">
          <Sparkles size={24} strokeWidth={1.5} />
          <strong>Quality, guaranteed</strong>
          <p>Stitch-checked, wash-tested, and shipped from our Mumbai studio within 48 hours.</p>
        </div>
      </section>

      <Newsletter />
    </main>
  );
}
