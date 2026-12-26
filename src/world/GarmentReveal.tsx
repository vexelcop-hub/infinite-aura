import type { Ref } from 'react';
import { PRODUCTS, type Product } from '../data/products';
import { inr } from '../utils/format';
import { navigate } from '../utils/router';

/**
 * Phase 06 — a garment becoming part of the cinematic world.
 *
 * Two choreographed photographic moments inside the scroll film,
 * driven entirely by the shared ScrollTrigger progress (the parent
 * sets opacity + the --gr reveal variable each frame):
 *
 *  - `emerge`: the Taupe Aura Hoodie rises out of forest shadow
 *    (clip reveal + brightness lift + slow settle) during The
 *    Forest — curiosity.
 *  - `detail`: the Eclipse Oversized Tee pushes into its fabric
 *    (honest crop-zoom onto the dropped-shoulder seam) during The
 *    Heights — anticipation becoming appreciation.
 *
 * Real catalog photography only — no invented imagery, no fake 3D
 * garments. The image is the route to the real product page; the
 * caption is a whisper (collection, name, price), never a CTA bar.
 * Rendered only in the WebGL journey; fallback visitors meet the
 * same garments in the destination editorial grid.
 */
export function garmentById(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

interface GarmentRevealProps {
  product: Product;
  variant: 'emerge' | 'detail';
  rootRef: Ref<HTMLDivElement>;
}

export function GarmentReveal({ product, variant, rootRef }: GarmentRevealProps) {
  return (
    <div className={`garment-reveal garment-reveal--${variant}`} ref={rootRef}>
      <button
        type="button"
        className="garment-reveal__media"
        aria-label={`View ${product.name}${product.badge ? `, ${product.badge}` : ''}`}
        onClick={() => navigate(`/product/${product.id}`)}
      >
        <img src={product.image} alt={product.alt} loading="lazy" decoding="async" />
        <span className="garment-reveal__veil" />
        {product.badge && <span className="tag tag--dark">{product.badge}</span>}
      </button>
      <div className="garment-reveal__meta" aria-hidden="true">
        <span className="eyebrow eyebrow--olive">
          {product.collectionLabel} — {product.category}
        </span>
        <span className="garment-reveal__name">{product.name}</span>
        <span className="garment-reveal__price">{inr(product.price)}</span>
      </div>
    </div>
  );
}
