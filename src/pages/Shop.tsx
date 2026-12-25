import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackageSearch } from 'lucide-react';
import { CATEGORIES, PRODUCTS, type Category } from '../data/products';
import ProductCard from '../components/ProductCard';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

type Filter = 'All' | Category;

export default function Shop() {
  usePageMeta({
    title: 'Shop the SS26 Collection',
    description:
      'Browse the full INFINITE AURA® SS26 collection — hoodies, outerwear, tees, bottoms and caps. Limited runs, no restocks.',
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = searchParams.get('category');
  const [filter, setFilter] = useState<Filter>(
    CATEGORIES.includes(initial as Filter) ? (initial as Filter) : 'All',
  );

  const visible = useMemo(
    () => (filter === 'All' ? PRODUCTS : PRODUCTS.filter((p) => p.category === filter)),
    [filter],
  );

  const select = (value: Filter) => {
    setFilter(value);
    setSearchParams(value === 'All' ? {} : { category: value }, { replace: true });
  };

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <Reveal>
        <p className="eyebrow">The collection</p>
        <h1 className="display h-section mt-1">Shop garments</h1>
        <p className="lede mt-2">
          Limited runs. Numbered production. When a size sells out, it does not come back.
        </p>
      </Reveal>

      <div className="shop-toolbar mt-4">
        <div className="filter-row" role="group" aria-label="Filter by category">
          {CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className={`filter-btn${filter === category ? ' is-active' : ''}`}
              onClick={() => select(category)}
              aria-pressed={filter === category}
            >
              {category}
            </button>
          ))}
        </div>
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }} aria-live="polite">
          {visible.length} garment{visible.length === 1 ? '' : 's'}
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state surface">
          <PackageSearch size={36} strokeWidth={1.2} aria-hidden="true" />
          <p className="display">Nothing in this orbit yet.</p>
          <p className="muted">No garments match this category right now.</p>
          <button type="button" className="btn btn-ghost mt-2" onClick={() => select('All')}>
            View all garments
          </button>
        </div>
      ) : (
        <div className="product-grid">
          {visible.map((product, i) => (
            <Reveal key={product.id} delay={(i % 4) * 80}>
              <ProductCard product={product} />
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}
