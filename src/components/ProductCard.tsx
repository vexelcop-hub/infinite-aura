import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import type { Product } from '../data/products';
import { useCart } from '../context/CartContext';
import { inr } from '../utils/format';
import { navigate } from '../utils/router';

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { add } = useCart();
  const off = product.compareAt
    ? Math.round(((product.compareAt - product.price) / product.compareAt) * 100)
    : 0;

  return (
    <motion.article
      className="product-card"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.55, delay: (index % 4) * 0.07, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* aria-label repeats the visible badge/discount tags so the
          accessible name contains the visible label (WCAG 2.5.3). */}
      <button
        type="button"
        className="product-media"
        onClick={() => navigate(`/product/${product.id}`)}
        aria-label={`View ${product.name}${product.badge ? `, ${product.badge}` : ''}${off > 0 ? `, ${off}% off` : ''}`}
      >
        <img src={product.image} alt={product.alt} loading="lazy" decoding="async" />
        <span className="product-media__veil" />
        {product.badge && <span className="tag tag--dark">{product.badge}</span>}
        {off > 0 && <span className="tag tag--olive">−{off}%</span>}
      </button>

      <div className="product-meta">
        <div className="product-meta__top">
          <span className="eyebrow eyebrow--olive">
            {product.collectionLabel} — {product.category}
          </span>
        </div>
        <button
          type="button"
          className="product-name"
          onClick={() => navigate(`/product/${product.id}`)}
        >
          {product.name}
        </button>
        <span className="product-color">{product.color}</span>
        <div className="product-row">
          <p className="price">
            {inr(product.price)}
            {product.compareAt && <s>{inr(product.compareAt)}</s>}
          </p>
          <button
            type="button"
            className="quick-add"
            onClick={() => add(product)}
            aria-label={`Quick add ${product.name} size ${product.defaultSize} to bag`}
          >
            <Plus size={15} /> Quick add
          </button>
        </div>
      </div>
    </motion.article>
  );
}
