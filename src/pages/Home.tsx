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
            <p className="eyebrow hero__kicker">INFINITE AURA® — Designed in India</p>
          </Reveal>
          <h1>
            <LineReveal>Not just what</LineReveal>
            <LineReveal delay={0.08}>
              <span className="hollow">you wear.</span>
            </LineReveal>
            <LineReveal delay={0.16}>
              What you <span className="serif">become.</span>
            </LineReveal>
          </h1>
          <Reveal delay={0.25}>
            <p className="hero__tag">Discover your aura. Define your presence.</p>
            <p className="hero__sub">
              Heavyweight tees, raw denim, training essentials and accessories with intent —
              made for the person you already are. Designed in India.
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
                <strong>4</strong>
                <span>Collections</span>
              </div>
              <div>
                <strong>₹4,999+</strong>
                <span>Free shipping</span>
              </div>
            </div>
          </Reveal>
        </div>

        <Reveal y={36} delay={0.15} className="hero__media-wrap">
          <div className="hero__media">
            <img
              ref={heroImg}
              src="/images/hero.jpg"
              alt="Two models in oversized dark and olive outfits in a sunlit concrete space"
              fetchPriority="high"
            />
            <p className="hero__caption">INFINITE AURA® — Campaign</p>
          </div>
          <span className="hero__badge">Discover your aura</span>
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
              Not just what you wear — what you become <i>✦</i> Infinite Aura® <i>✦</i> Discover
              your aura <i>✦</i> Free shipping over ₹4,999 <i>✦</i>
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
              <figcaption>Editorial — Structure &amp; Shadow</figcaption>
            </figure>
          </Reveal>
          <div className="manifesto__text">
            <Reveal>
              <p className="eyebrow eyebrow--olive">01 — The Aura Within</p>
              <h2 id="manifesto-title" className="sr-only">
                The Infinite Aura philosophy
              </h2>
              <p className="lead">
                Your <em>presence</em> begins before a word is spoken. What you wear is how
                that presence takes form — a decision repeated daily, until it becomes identity.
              </p>
              <p className="body-copy">
                INFINITE AURA® is an independent label for people who dress with intent. We
                build in heavyweight fabrics, honest denim and matte metals — pieces made to
                be worn often, faded naturally and kept. No logos screaming. No disposable
                seasons. Just well-made things for the person you already are.
              </p>
            </Reveal>
            <Reveal delay={0.12}>
              <div className="manifesto__values">
                <div>
                  <strong>Heavyweight, honestly built</strong>
                  <p>240 GSM tees, 450 GSM fleece, 13.5 oz selvedge — the weights behind the pieces, stated plainly.</p>
                </div>
                <div>
                  <strong>Designed, not printed</strong>
                  <p>Silhouettes first. Graphics whisper — they never shout.</p>
                </div>
                <div>
                  <strong>Honest pricing</strong>
                  <p>Premium materials, priced without theatre.</p>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- COLLECTIONS ---------- */}
      <section className="section shift" id="collections" aria-labelledby="collections-title">
        <div className="wrap">
          <div className="section-head">
            <div>
              <Reveal>
                <p className="eyebrow eyebrow--light">02 — Discover Your Aura</p>
                <h2 id="collections-title">
                  <LineReveal>Discover your</LineReveal>
                  <LineReveal delay={0.08}>
                    <span className="serif">aura.</span>
                  </LineReveal>
                </h2>
              </Reveal>
            </div>
            <Reveal delay={0.15}>
              <p className="shift-intro">
                There is more to your style than what you already know. Four worlds — street,
                training, denim and detail — one wardrobe, entirely yours to shape.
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
                <p className="eyebrow eyebrow--olive">Featured pieces</p>
                <h2 id="featured-title">
                  <LineReveal>Icons of the</LineReveal>
                  <LineReveal delay={0.08}>
                    <span className="serif">aura.</span>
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
          <img src="/images/campaign-fold.jpg" alt="A monumental folded porcelain pavilion rising from a green valley in golden-hour light" loading="lazy" />
        </div>
        <div className="campaign__inner">
          <Reveal>
            <p className="eyebrow eyebrow--light">06 — Infinite Possibilities</p>
            <h2>
              <LineReveal>There is no single</LineReveal>
              <LineReveal delay={0.1}>
                <span className="hollow">way to be you.</span>
              </LineReveal>
            </h2>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="campaign__row">
              <p className="campaign__copy">
                A folded pavilion in an open valley — architecture reduced to a single
                gesture, rising out of the land. It is the world our portal takes you
                through: porcelain folds, green fields, and room to become whoever
                you are next.
              </p>
              <button
                type="button"
                className="btn btn--bone"
                onClick={() => navigate('/shop')}
              >
                Shop the collection <ArrowRight size={16} />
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
          <p>Free on orders over ₹4,999 — ₹149 flat below the threshold.</p>
        </div>
        <div className="perk">
          <RotateCcw size={24} strokeWidth={1.5} />
          <strong>7-day easy returns</strong>
          <p>If the size isn’t right, you can return or exchange within 7 days.</p>
        </div>
        <div className="perk">
          <ShieldCheck size={24} strokeWidth={1.5} />
          <strong>Secure checkout</strong>
          <p>Pay securely online, or choose cash on delivery at checkout.</p>
        </div>
        <div className="perk">
          <Sparkles size={24} strokeWidth={1.5} />
          <strong>Checked before it ships</strong>
          <p>Every piece is stitch-checked and wash-tested before it leaves the studio.</p>
        </div>
      </section>

      <Newsletter />
    </main>
  );
}
