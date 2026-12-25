import { useMemo, useState } from 'react';
import { ArrowUpDown, Search, SearchX } from 'lucide-react';
import { CATEGORIES, COLLECTIONS, PRODUCTS } from '../data/products';
import { ProductCard } from '../components/ProductCard';
import { Reveal } from '../components/Reveal';
import { navigate } from '../utils/router';

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'name';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'name', label: 'Name A–Z' },
];

// M28 consolidation: labels derive from COLLECTIONS instead of a second
// hardcoded copy of the same names.
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export function Shop({
  collection,
  category,
  search,
}: {
  collection?: string;
  category?: string;
  search?: string;
}) {
  const [activeCollection, setActiveCollection] = useState(collection ?? 'all');
  const [activeCategory, setActiveCategory] = useState(category ?? 'All');
  const [query, setQuery] = useState(search ?? '');
  const [sort, setSort] = useState<SortKey>('featured');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = PRODUCTS.filter((p) => {
      if (activeCollection !== 'all' && p.collection !== activeCollection) return false;
      if (activeCategory !== 'All' && p.category !== activeCategory) return false;
      if (q) {
        const hay = `${p.name} ${p.category} ${p.collectionLabel} ${p.color}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    switch (sort) {
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'name':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      default:
        sorted.sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false));
    }
    return sorted;
  }, [activeCollection, activeCategory, query, sort]);

  const clearAll = () => {
    setActiveCollection('all');
    setActiveCategory('All');
    setQuery('');
    setSort('featured');
  };

  const headingCollection =
    activeCollection !== 'all'
      ? titleCase(COLLECTIONS.find((c) => c.id === activeCollection)?.name ?? '')
      : null;

  return (
    <main>
      <div className="page-head">
        <p className="eyebrow eyebrow--olive">Shop — Discover Your Aura</p>
        <h1>
          {headingCollection ? (
            headingCollection.includes(' ') ? (
              <>
                {headingCollection.split(' ')[0]}{' '}
                <span className="serif">{headingCollection.split(' ').slice(1).join(' ')}</span>
              </>
            ) : (
              <>
                The <span className="serif">{headingCollection}</span>
              </>
            )
          ) : (
            <>
              Shop <span className="serif">all</span>
            </>
          )}
        </h1>
        <div className="page-head__row">
          <p className="page-head__copy">
            {headingCollection
              ? `${headingCollection} — heavyweight, honest and made to be lived in.`
              : 'Every piece in one place. Filter by collection or category, sort by price — and find the ones that already feel like you.'}
          </p>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('/story')}>
            Our Story
          </button>
        </div>
        <figure className="page-head__media">
          <img
            src="/images/campaign-crease.jpg"
            alt="Close-up of a folded porcelain wall traced by a diagonal line of light"
            loading="lazy"
          />
        </figure>
      </div>

      {/* mobile / tablet category chips */}
      <div className="chip-row" role="group" aria-label="Filter by category">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={activeCategory === c}
            className={`chip ${activeCategory === c ? 'chip--active' : ''}`}
            onClick={() => setActiveCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="shop-layout">
        <aside className="shop-side" aria-label="Product filters">
          <div className="shop-group shop-search">
            <h2>Search</h2>
            <Search size={16} aria-hidden />
            <label htmlFor="shop-search" className="sr-only">
              Search products
            </label>
            <input
              id="shop-search"
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pieces…"
            />
          </div>

          <div className="shop-group">
            <h2>Collection</h2>
            <div className="pill-list">
              <button
                type="button"
                className={`side-link ${activeCollection === 'all' ? 'side-link--active' : ''}`}
                onClick={() => setActiveCollection('all')}
                aria-pressed={activeCollection === 'all'}
              >
                All Collections
              </button>
              {COLLECTIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`side-link ${activeCollection === c.id ? 'side-link--active' : ''}`}
                  onClick={() => setActiveCollection(c.id)}
                  aria-pressed={activeCollection === c.id}
                >
                  {c.index} · {c.name.charAt(0) + c.name.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="shop-group">
            <h2>Category</h2>
            <div className="pill-list">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`side-link ${activeCategory === c ? 'side-link--active' : ''}`}
                  onClick={() => setActiveCategory(c)}
                  aria-pressed={activeCategory === c}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {(activeCollection !== 'all' || activeCategory !== 'All' || query) && (
            <button type="button" className="text-btn" onClick={clearAll}>
              Clear all filters
            </button>
          )}
        </aside>

        <section aria-label="Products">
          <div className="shop-toolbar">
            <p className="shop-toolbar__count" aria-live="polite">
              <strong>{results.length}</strong> {results.length === 1 ? 'piece' : 'pieces'}
              {query && (
                <>
                  {' '}
                  for “<strong>{query}</strong>”
                </>
              )}
            </p>
            <label className="sort-wrap">
              <ArrowUpDown size={14} aria-hidden /> Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                aria-label="Sort products"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {results.length === 0 ? (
            <div className="empty-state" role="status">
              <SearchX size={36} strokeWidth={1.4} />
              <h2>No pieces match — yet</h2>
              <p>Try a different category, collection or search term.</p>
              <button type="button" className="btn btn--dark" onClick={clearAll}>
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="grid-products shop-grid">
              {results.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </div>
          )}
        </section>
      </div>

      <Reveal>
        <div className="section" style={{ paddingTop: 0 }}>
          <div className="wrap" style={{ textAlign: 'center' }}>
            <p className="eyebrow eyebrow--olive" style={{ justifyContent: 'center' }}>
              Can’t decide?
            </p>
            <h2
              style={{
                fontSize: 'clamp(1.8rem, 4vw, 3rem)',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '-0.02em',
                margin: '14px 0 10px',
              }}
            >
              Start with the Eclipse Tee
            </h2>
            <p style={{ color: 'var(--ink-60)', maxWidth: '52ch', margin: '0 auto 24px' }}>
              The piece the label is built around — 240 GSM, boxy and logo-free. The easiest
              place to start.
            </p>
            <button type="button" className="btn btn--dark" onClick={() => navigate('/product/eclipse-oversized-tee')}>
              Shop the Eclipse Tee
            </button>
          </div>
        </div>
      </Reveal>
    </main>
  );
}
