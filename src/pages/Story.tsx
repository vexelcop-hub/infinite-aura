import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { LineReveal, Reveal } from '../components/Reveal';
import { Newsletter } from '../components/Newsletter';
import { navigate } from '../utils/router';

export function Story() {
  useEffect(() => {
    if (window.location.hash.includes('philosophy')) {
      const t = window.setTimeout(() => {
        document.getElementById('philosophy')?.scrollIntoView({ behavior: 'smooth' });
      }, 380);
      return () => window.clearTimeout(t);
    }
  }, []);

  return (
    <main>
      <section className="story-hero" aria-labelledby="story-title">
        <p className="eyebrow eyebrow--olive">Our Story — Est. India</p>
        <h1 id="story-title">
          <LineReveal>An aura is</LineReveal>
          <LineReveal delay={0.08}>
            <span className="hollow">earned,</span>
          </LineReveal>
          <LineReveal delay={0.16}>
            never <span className="olive">worn.</span>
          </LineReveal>
        </h1>
      </section>

      <div className="story-grid">
        <Reveal className="fig-a">
          <figure style={{ height: '100%' }}>
            <img src="/images/campaign.jpg" alt="Models in Infinite Aura outfits walking through a concrete colonnade" loading="lazy" />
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
          <p className="eyebrow eyebrow--olive">The Philosophy</p>
          <h2 id="philosophy-title" style={{ marginTop: 16 }}>
            The art of dressing is the new aura
          </h2>
          <p>
            Infinite Aura® began with a simple frustration: India had world-class tailors,
            mills and craftsmanship — but few labels building with true intent. Streetwear that
            respects the body. Gym wear that respects the athlete. Denim that respects the
            decade you’ll spend in it. Accessories that finish, rather than shout.
          </p>
          <p>
            So we built one. Every piece starts as a silhouette study, gets cut in heavyweight
            fabric, and is wash-tested, stitch-checked and worn hard by our own team before it
            ever reaches the drop. If it doesn’t change how we walk into a room, it doesn’t ship.
          </p>
          <p>
            <strong style={{ color: 'var(--obsidian)' }}>The Aura Shift</strong> is our way of
            dressing across moods without losing yourself — street, gym, denim, accessories —
            four dialects of the same language.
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
            Patterned, sampled and perfected between Mumbai and Kerala — for Indian summers,
            Indian commutes and Indian confidence.
          </p>
        </div>
        <div>
          <span className="num">03</span>
          <h3>Built to be kept</h3>
          <p>
            No disposable seasons. No logo walls. Pieces engineered to fade, soften and become
            more yours every year.
          </p>
        </div>
      </section>

      <section className="story-copy" aria-labelledby="roadmap-title" style={{ textAlign: 'center' }}>
        <Reveal>
          <p className="eyebrow eyebrow--olive" style={{ justifyContent: 'center' }}>
            What’s Next
          </p>
          <h2 id="roadmap-title" style={{ marginTop: 16 }}>
            Season 002 &amp; the digital flagship
          </h2>
          <p style={{ maxWidth: '62ch', margin: '0 auto 18px' }}>
            This frontend is Season 001’s home. Next, we wire it to Supabase — accounts,
            wishlist and live inventory — and Razorpay for secure UPI &amp; card checkout, with
            an admin studio for drops and orders. Same aura, stronger spine.
          </p>
          <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
            Shop Season 001 <ArrowRight size={16} />
          </button>
        </Reveal>
      </section>

      <Newsletter />
    </main>
  );
}
