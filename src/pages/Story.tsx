import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCcw, Ruler, Truck } from 'lucide-react';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

export default function Story() {
  usePageMeta({
    title: 'The House',
    description:
      'The story behind INFINITE AURA®: limited-run garments, heavyweight fabrics and a house built in the void.',
  });
  return (
    <>
      <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
        <div className="story-hero">
          <Reveal>
            <p className="eyebrow">The house</p>
            <h1 className="display h-section mt-1">Born in the void</h1>
            <p className="lede mt-2">
              INFINITE AURA® began with a single question: what would clothing look like if it were
              designed as energy rather than fabric? The answer is a wardrobe of heavy, honest
              garments — each one cut to hold its shape, its colour, and its wearer.
            </p>
            <p className="lede mt-2">
              We produce in limited runs because scarcity is not a marketing trick here. It is a
              promise: the garment you own will never be mass-printed, never restocked, never
              ordinary.
            </p>
            <Link to="/shop" className="btn btn-primary mt-3">
              Shop the collection <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Reveal>
          <Reveal delay={120}>
            <img
              src="/images/story-atelier.webp"
              alt="Tailor adjusting a black INFINITE AURA hoodie on a dress form in a dark atelier"
              width={1400}
              height={1867}
              decoding="async"
              loading="lazy"
            />
          </Reveal>
        </div>

        <Reveal>
          <blockquote className="pull-quote mt-4" style={{ margin: '4rem auto 0', textAlign: 'center' }}>
            “You do not wear the colour. You wear the field it creates around you.”
          </blockquote>
        </Reveal>
      </div>

      <section className="section" style={{ paddingTop: 0 }} aria-labelledby="care-heading">
        <div className="wrap">
          <Reveal>
            <h2 id="care-heading" className="display h-section mb-4">
              Wearing the aura
            </h2>
          </Reveal>
          <div className="value-row">
            <Reveal>
              <div className="surface value-card" id="shipping-returns">
                <Truck size={22} color="var(--aura-soft)" aria-hidden="true" />
                <h3>Shipping &amp; returns</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Tracked delivery across India in 3–7 days. Free over ₹9,999. Size exchanges are
                  free within 14 days — unworn, tags attached.
                </p>
              </div>
            </Reveal>
            <Reveal delay={90}>
              <div className="surface value-card" id="size-guide">
                <Ruler size={22} color="var(--aura-soft)" aria-hidden="true" />
                <h3>Size guide</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Every garment is cut oversized. If you are between sizes, size down for a
                  regular fit or stay true for the intended silhouette.
                </p>
              </div>
            </Reveal>
            <Reveal delay={180}>
              <div className="surface value-card">
                <RefreshCcw size={22} color="var(--aura-soft)" aria-hidden="true" />
                <h3>Garment care</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Cold machine wash, inside out. Hang dry in shade. The Eclipse print and halo
                  embroidery are built to soften, not fade.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
