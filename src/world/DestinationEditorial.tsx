import { ArrowRight, ArrowUpRight, Plus } from 'lucide-react';
import { COLLECTIONS, PRODUCTS, type Product } from '../data/products';
import { ProductCard } from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import { inr } from '../utils/format';
import { navigate, shopUrl } from '../utils/router';

/**
 * The Destination editorial (M10) — where the immersive journey
 * resolves into real fashion commerce. One featured garment per
 * collection from the live catalog (never invented data), rendered
 * with the store's own ProductCard: real photography, names, prices,
 * product-page navigation and quick-add into the existing cart.
 *
 * Used twice by WorldPreview: as the finale panel revealed at the end
 * of the WebGL journey, and in-flow in the static fallback so
 * reduced-motion / no-WebGL visitors shop the destination directly.
 *
 * Phase 06: in the finale variant the first featured garment becomes
 * the hero — large photographic reveal, then name/price/quick-add —
 * with the remaining featured garments as supporting cards. The
 * fallback variant keeps the original even grid (exactly one card
 * per collection, as its tests pin).
 */
const FEATURED: Product[] = COLLECTIONS.map(
  (c) =>
    PRODUCTS.find((p) => p.collection === c.id && p.featured) ??
    PRODUCTS.find((p) => p.collection === c.id),
).filter((p): p is Product => Boolean(p));

export function DestinationEditorial({ variant }: { variant: 'finale' | 'fallback' }) {
  const { add } = useCart();
  const hero = FEATURED[0];
  const grid = variant === 'finale' ? FEATURED.slice(1) : FEATURED;
  return (
    <section
      className={`world-editorial world-editorial--${variant}`}
      aria-label="The Destination — shop INFINITE AURA"
    >
      <p className="world-editorial__kicker">The Destination · INFINITE&nbsp;AURA<sup>®</sup></p>
      <h2 className="world-editorial__title">
        Not just what you wear. <span className="serif">What you become.</span>
      </h2>
      <p className="world-editorial__sub">Discover your aura. Define your presence.</p>

      {variant === 'finale' && hero && (
        <div className="world-editorial__hero">
          <button
            type="button"
            className="world-editorial__hero-media"
            aria-label={`View ${hero.name}${hero.badge ? `, ${hero.badge}` : ''}`}
            onClick={() => navigate(`/product/${hero.id}`)}
          >
            <img src={hero.image} alt={hero.alt} loading="lazy" decoding="async" />
            <span className="product-media__veil" />
            {hero.badge && <span className="tag tag--dark">{hero.badge}</span>}
          </button>
          <div className="world-editorial__hero-meta">
            <span className="eyebrow eyebrow--olive">
              {hero.collectionLabel} — {hero.category}
            </span>
            <button
              type="button"
              className="product-name world-editorial__hero-name"
              onClick={() => navigate(`/product/${hero.id}`)}
            >
              {hero.name}
            </button>
            <span className="product-color">{hero.color}</span>
            <p className="world-editorial__hero-desc">{hero.description}</p>
            <div className="product-row">
              <p className="price">
                {inr(hero.price)}
                {hero.compareAt && <s>{inr(hero.compareAt)}</s>}
              </p>
              <button
                type="button"
                className="quick-add"
                onClick={() => add(hero)}
                aria-label={`Quick add ${hero.name} size ${hero.defaultSize} to bag`}
              >
                <Plus size={15} /> Quick add
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="world-editorial__grid">
        {grid.map((product, i) => (
          <ProductCard key={product.id} product={product} index={i} />
        ))}
      </div>

      <div className="world-editorial__collections">
        {COLLECTIONS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="world-editorial__chip"
            onClick={() => navigate(shopUrl({ collection: c.id }))}
          >
            {c.name} <ArrowUpRight size={13} />
          </button>
        ))}
      </div>

      <div className="world-editorial__actions">
        <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
          Explore the collection <ArrowRight size={15} />
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => navigate('/story')}>
          Our story
        </button>
      </div>
    </section>
  );
}
