import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp, ShoppingBag } from 'lucide-react';
import { PRODUCTS, type Product } from '../data/products';
import ProductCard from '../components/ProductCard';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

// The Three.js world is split into its own chunk — it never loads for
// visitors who only want to shop.
const AuraScene = lazy(() => import('../components/AuraScene'));

interface Chapter {
  index: string;
  title: string;
  body: string;
  products?: Product[];
}

const CHAPTERS: Chapter[] = [
  {
    index: '01',
    title: 'The Void',
    body: 'Every aura begins in darkness. This is where the garments are born — in the space before light, before shape, before the first stitch.',
  },
  {
    index: '02',
    title: 'The Monolith',
    body: 'One slab of obsidian stands at the centre of the world. It is not a monument. It is a promise — that what you wear here was built to outlast trends, seasons and noise.',
    products: [PRODUCTS[0], PRODUCTS[1]],
  },
  {
    index: '03',
    title: 'The Aura Field',
    body: 'Violet and gold drift through the dark — the energy every INFINITE AURA® garment is cut to carry. You do not wear the colour. You wear the field it creates around you.',
    products: [PRODUCTS[2], PRODUCTS[3]],
  },
  {
    index: '04',
    title: 'The Totems',
    body: 'Each ring marks a garment that survived the journey. Bone, violet, washed black — the full spectrum of the drop, waiting to be claimed.',
    products: [PRODUCTS[4], PRODUCTS[5], PRODUCTS[6], PRODUCTS[7]],
  },
  {
    index: '05',
    title: 'The Threshold',
    body: 'The journey ends where shopping begins. Cross the threshold and the world becomes yours — every garment, every size, one click away.',
  },
];

export default function Experience() {
  usePageMeta({
    title: 'The Experience',
    description:
      'Walk five chapters of the INFINITE AURA® world — The Void, The Monolith, The Aura Field, The Totems and The Threshold — and discover the garments inside them.',
  });
  const [activeChapter, setActiveChapter] = useState(0);
  const chaptersRef = useRef<HTMLDivElement>(null);

  // Wayfinding is driven by the chapter actually on screen, so the rail works
  // identically with and without WebGL.
  useEffect(() => {
    const sections = chaptersRef.current?.querySelectorAll<HTMLElement>('[data-chapter]');
    if (!sections || sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const index = Number((entry.target as HTMLElement).dataset.chapter);
            if (!Number.isNaN(index)) setActiveChapter(index);
          }
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const active = CHAPTERS[activeChapter] ?? CHAPTERS[0];

  return (
    <div className="experience-shell">
      <Suspense fallback={<div className="experience-fallback" aria-hidden="true" />}>
        <AuraScene chapters={CHAPTERS.length} />
      </Suspense>

      <nav className="experience-rail" aria-label="Experience chapters">
        <h1 className="experience-rail__title">The Experience</h1>
        {CHAPTERS.map((chapter, i) => (
          <a
            key={chapter.index}
            href={`#chapter-${chapter.index}`}
            className={i === activeChapter ? 'is-active' : ''}
            aria-current={i === activeChapter ? 'true' : undefined}
          >
            <span className="experience-rail__index">{chapter.index}</span>
            {chapter.title}
          </a>
        ))}
      </nav>

      <div className="experience-status" aria-live="polite">
        <span>
          {active.index} / {String(CHAPTERS.length).padStart(2, '0')} · {active.title}
        </span>
        <Link to="/shop">Shop</Link>
      </div>

      <div className="experience-chapters" ref={chaptersRef}>
        {CHAPTERS.map((chapter, i) => (
          <section
            key={chapter.index}
            id={`chapter-${chapter.index}`}
            data-chapter={i}
            className="chapter"
            aria-label={chapter.title}
          >
            <div className="wrap">
              <Reveal>
                <div className={`chapter__panel${chapter.products ? ' chapter__panel--wide' : ''}`}>
                  <p className="chapter__index">Chapter {chapter.index}</p>
                  <h2 className="display">{chapter.title}</h2>
                  <p>{chapter.body}</p>
                  {chapter.products && (
                    <div className="chapter__products">
                      {chapter.products.map((product) => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </div>
                  )}
                  {i === CHAPTERS.length - 1 && (
                    <div className="row mt-3" style={{ flexWrap: 'wrap' }}>
                      <Link to="/shop" className="btn btn-primary">
                        <ShoppingBag size={16} aria-hidden="true" /> Shop the collection
                      </Link>
                      <Link to="/shop" className="btn btn-ghost">
                        Browse garments <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </div>
              </Reveal>
            </div>
          </section>
        ))}

        <div className="wrap" style={{ paddingBottom: '5rem' }}>
          <Reveal>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link to="/shop" className="btn btn-ghost">
                <ArrowUp size={16} aria-hidden="true" /> Back to shopping
              </Link>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
