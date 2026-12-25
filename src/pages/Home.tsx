import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowDown, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { PRODUCTS } from '../data/products';
import ProductCard from '../components/ProductCard';
import Reveal from '../components/Reveal';
import { pushToast } from '../lib/toast';
import { isValidEmail } from '../lib/validation';
import { heroSrcSet } from '../lib/images';
import { usePageMeta } from '../lib/seo';

const featured = PRODUCTS.filter((p) => p.featured);

const MARQUEE = [
  'Limited runs',
  '480 GSM fleece',
  'Garment-washed',
  'Free shipping over ₹9,999',
  'Designed in the void',
  'No restocks',
];

export default function Home() {
  usePageMeta({
    title: 'Clothing Beyond the Ordinary',
  });
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [emailError, setEmailError] = useState('');

  const subscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setEmailError('Enter a valid email to join the list.');
      return;
    }
    setEmailError('');
    setSubscribed(true);
    pushToast('Welcome to the aura. First drop access unlocked.', 'ok');
  };

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="hero" aria-label="INFINITE AURA introduction">
        <div className="hero__media">
          <img
            src="/images/hero-campaign.webp"
            srcSet={heroSrcSet('/images/hero-campaign.webp')}
            sizes="100vw"
            alt="Model wearing the INFINITE AURA hooded shell in a dark void with violet light"
            fetchPriority="high"
            decoding="async"
            width={1400}
            height={1867}
          />
        </div>
        <div className="hero__scrim" aria-hidden="true" />
        <div className="wrap hero__content">
          <Reveal>
            <p className="eyebrow">Clothing beyond the ordinary</p>
            <h1 className="display hero__title">
              Wear the <span className="aura-text">infinite</span>
            </h1>
            <p className="lede">
              INFINITE AURA® is a luxury-meets-streetwear house. Limited-run garments engineered
              as wearable aura — heavy fleece, technical shells, and essentials cut like armour.
            </p>
            <div className="hero__cta-row">
              <Link to="/shop" className="btn btn-primary">
                Shop the collection <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/experience" className="btn btn-ghost">
                Enter the experience
              </Link>
            </div>
          </Reveal>
        </div>
        <span className="hero__scroll-hint" aria-hidden="true">
          Scroll
        </span>
      </section>

      {/* ── Marquee ──────────────────────────────────────────────────── */}
      <div className="marquee" aria-hidden="true">
        <div className="marquee__track">
          {[...MARQUEE, ...MARQUEE].map((item, i) => (
            <span key={i}>
              {item} <b>✦</b>
            </span>
          ))}
        </div>
      </div>

      {/* ── Featured ─────────────────────────────────────────────────── */}
      <section className="section" aria-labelledby="featured-heading">
        <div className="wrap">
          <Reveal>
            <div className="spread mb-4" style={{ flexWrap: 'wrap' }}>
              <div>
                <p className="eyebrow">The current drop</p>
                <h2 id="featured-heading" className="display h-section mt-1">
                  Featured garments
                </h2>
              </div>
              <Link to="/shop" className="btn btn-ghost">
                View all <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
          <div className="product-grid">
            {featured.map((product, i) => (
              <Reveal key={product.id} delay={i * 90}>
                <ProductCard product={product} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Experience teaser ────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 0 }} aria-labelledby="experience-heading">
        <div className="wrap">
          <Reveal>
            <div className="surface" style={{ padding: 'clamp(2.5rem, 6vw, 5rem)', position: 'relative', overflow: 'hidden' }}>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'radial-gradient(ellipse 55% 70% at 85% 20%, rgba(139,124,246,0.22), transparent 65%), radial-gradient(ellipse 40% 50% at 10% 90%, rgba(201,164,92,0.12), transparent 60%)',
                }}
              />
              <div style={{ position: 'relative', maxWidth: '620px' }}>
                <p className="eyebrow">Immersive experience</p>
                <h2 id="experience-heading" className="display h-section mt-1">
                  Travel through the void
                </h2>
                <p className="lede mt-2">
                  A scroll journey through the world the garments were born in — past the Monolith,
                  through the Aura Field, to the Threshold. Discover the collection as you travel.
                </p>
                <Link to="/experience" className="btn btn-aura mt-3">
                  Begin the journey <ArrowDown size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── House values ─────────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 0 }} aria-labelledby="values-heading">
        <div className="wrap">
          <Reveal>
            <p className="eyebrow">Why aura</p>
            <h2 id="values-heading" className="display h-section mt-1 mb-4">
              Built to be worn, not scrolled past
            </h2>
          </Reveal>
          <div className="value-row">
            <Reveal>
              <div className="surface value-card">
                <Sparkles size={22} color="var(--aura-soft)" aria-hidden="true" />
                <h3>Limited runs</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Every garment is produced in a numbered run. When it is gone, it is gone — no
                  restocks, no reprints.
                </p>
              </div>
            </Reveal>
            <Reveal delay={90}>
              <div className="surface value-card">
                <ShieldCheck size={22} color="var(--aura-soft)" aria-hidden="true" />
                <h3>Honest materials</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Heavyweight fleece, Japanese denim, taped technical shells. Fabric weights and
                  construction are printed on every product page.
                </p>
              </div>
            </Reveal>
            <Reveal delay={180}>
              <div className="surface value-card">
                <Truck size={22} color="var(--aura-soft)" aria-hidden="true" />
                <h3>Free shipping over ₹9,999</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Tracked delivery across India, with easy size exchanges inside 14 days. No
                  questions, no restocking fees.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── Newsletter ───────────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 0 }} aria-labelledby="newsletter-heading">
        <div className="wrap">
          <Reveal>
            <div className="newsletter">
              <p className="eyebrow">The inner circle</p>
              <h2 id="newsletter-heading" className="display h-section">
                First access to every drop
              </h2>
              <p className="lede" style={{ textAlign: 'center' }}>
                Drops sell out in hours. Join the list and wear the next one before it opens to
                everyone else.
              </p>
              {subscribed ? (
                <p className="notice notice--ok" role="status">
                  <ShieldCheck size={18} aria-hidden="true" />
                  You are on the list. Watch your inbox for the next threshold.
                </p>
              ) : (
                <form onSubmit={subscribe} noValidate>
                  <label className="sr-only" htmlFor="newsletter-email">
                    Email address
                  </label>
                  <input
                    id="newsletter-email"
                    className="input"
                    type="email"
                    placeholder="you@aura.world"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={emailError ? 'true' : undefined}
                    aria-describedby={emailError ? 'newsletter-error' : undefined}
                    autoComplete="email"
                  />
                  <button type="submit" className="btn btn-primary">
                    Join
                  </button>
                </form>
              )}
              {emailError && (
                <p id="newsletter-error" className="field-error" role="alert">
                  {emailError}
                </p>
              )}
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
