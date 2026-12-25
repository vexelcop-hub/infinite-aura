import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { LineReveal, Reveal } from '../components/Reveal';
import { Newsletter } from '../components/Newsletter';
import { navigate } from '../utils/router';

export function Story() {
  useEffect(() => {
    const scrollToPhilosophy = () => {
      if (!window.location.hash.includes('philosophy')) return;
      window.setTimeout(() => {
        document.getElementById('philosophy')?.scrollIntoView({ behavior: 'smooth' });
      }, 380);
    };
    scrollToPhilosophy();
    window.addEventListener('hashchange', scrollToPhilosophy);
    return () => window.removeEventListener('hashchange', scrollToPhilosophy);
  }, []);

  return (
    <main>
      <section className="story-hero" aria-labelledby="story-title">
        <p className="eyebrow eyebrow--olive">Our Story — Designed in India</p>
        <h1 id="story-title">
          <LineReveal>Discover your</LineReveal>
          <LineReveal delay={0.08}>
            <span className="hollow">aura.</span>
          </LineReveal>
          <LineReveal delay={0.16}>
            Define your <span className="serif">presence.</span>
          </LineReveal>
        </h1>
      </section>

      <div className="story-grid">
        <Reveal className="fig-a">
          <figure style={{ height: '100%' }}>
            <img src="/images/campaign-valley.jpg" alt="Mist rolling through a green valley at sunrise, a winding path below" loading="lazy" />
          </figure>
        </Reveal>
        <Reveal className="fig-b" delay={0.1}>
          <figure style={{ height: '100%' }}>
            <img src="/images/tailored-portrait.jpg" alt="Editorial portrait in dark tailored layers" loading="lazy" />
          </figure>
        </Reveal>
        <Reveal className="fig-c">
          <figure style={{ height: '100%' }}>
            <img src="/images/collection-denim.jpg" alt="Raw denim outfit against a textured plaster wall" loading="lazy" />
          </figure>
        </Reveal>
      </div>

      <section className="story-copy" id="philosophy" aria-labelledby="philosophy-title">
        <Reveal>
          <p className="eyebrow eyebrow--olive">01 — The Aura Within</p>
          <h2 id="philosophy-title" style={{ marginTop: 16 }}>
            Not just what you wear. <span className="serif">What you become.</span>
          </h2>
          <p>
            INFINITE AURA® began with a simple frustration: plenty of clothing, little of it
            made with intent. Streetwear that respects the body. Training pieces that respect
            the athlete. Denim that respects the years you’ll spend in it. Accessories that
            finish a look, rather than shout over it.
          </p>
          <p>
            So we built one. Every piece starts as a silhouette study, is cut in heavyweight
            fabric, and is wash-tested and stitch-checked before it reaches you. If it doesn’t
            change how we walk into a room, it doesn’t ship.
          </p>
          <p>
            <strong style={{ color: 'var(--obsidian)' }}>Discover your aura</strong> is how we
            think about it — street, training, denim and detail: four ways of saying the same
            thing, in your voice, not ours.
          </p>
        </Reveal>
      </section>

      <section className="story-values" aria-label="Brand values">
        <div>
          <span className="num">01</span>
          <h3>Fabric first</h3>
          <p>
            240 GSM tees. 450 GSM fleece. 13.5 oz selvedge. We buy cloth the way tailors do —
            by hand feel, not by spreadsheet.
          </p>
        </div>
        <div>
          <span className="num">02</span>
          <h3>Designed in India</h3>
          <p>
            Patterned and sampled in India — cut for Indian summers, Indian commutes and the
            way you actually live.
          </p>
        </div>
        <div>
          <span className="num">03</span>
          <h3>Built to be kept</h3>
          <p>
            No disposable seasons. No logo walls. Pieces made to fade, soften and become more
            yours every year.
          </p>
        </div>
      </section>

      <section className="story-copy" aria-labelledby="roadmap-title" style={{ textAlign: 'center' }}>
        <Reveal>
          <p className="eyebrow eyebrow--olive" style={{ justifyContent: 'center' }}>
            06 — Infinite Possibilities
          </p>
          <h2 id="roadmap-title" style={{ marginTop: 16 }}>
            There is no single way <span className="serif">to be you.</span>
          </h2>
          <p style={{ maxWidth: '62ch', margin: '0 auto 18px' }}>
            Your style. Your choices. Your expression. Explore the collections, find the pieces
            that already feel like you — and carry them with confidence.
          </p>
          <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
            Shop the collection <ArrowRight size={16} />
          </button>
        </Reveal>
      </section>

      <Newsletter />
    </main>
  );
}
