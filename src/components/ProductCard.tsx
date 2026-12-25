import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { totalStock, type Product } from '../data/products';
import { formatPrice } from '../lib/format';
import { imageSrcSet } from '../lib/images';

interface ProductCardProps {
  product: Product;
}

export default function ProductCard({ product }: ProductCardProps) {
  const soldOut = totalStock(product) === 0;
  return (
    <article className="product-card">
      <Link to={`/product/${product.slug}`} className="product-card__link">
        <div className="product-card__media">
          {product.limited && (
            <span className="chip chip--aura product-card__badge">Limited</span>
          )}
          <img
            src={product.image}
            srcSet={imageSrcSet(product.image)}
            sizes="(max-width: 720px) 88vw, (max-width: 1100px) 44vw, 320px"
            alt={product.alt}
            loading="lazy"
            decoding="async"
            width={1400}
            height={1400}
          />
          <span className="btn btn-primary btn-block product-card__quick">
            View garment <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </div>
        <div className="product-card__body">
          <h3 className="product-card__name">{product.name}</h3>
          <div className="product-card__meta">
            <span className="product-card__price">
              {soldOut ? 'Sold out' : formatPrice(product.priceMinor)}
            </span>
            <span className="product-card__cat">{product.category}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
