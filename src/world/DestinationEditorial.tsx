import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { COLLECTIONS, PRODUCTS, type Product } from '../data/products';
import { ProductCard } from '../components/ProductCard';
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
 */
const FEATURED: Product[] = COLLECTIONS.map(
  (c) =>
    PRODUCTS.find((p) => p.collection === c.id && p.featured) ??
    PRODUCTS.find((p) => p.collection === c.id),
).filter((p): p is Product => Boolean(p));

export function DestinationEditorial({ variant }: { variant: 'finale' | 'fallback' }) {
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

      <div className="world-editorial__grid">
        {FEATURED.map((product, i) => (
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
