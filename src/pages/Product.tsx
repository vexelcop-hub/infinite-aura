import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { getProductBySlug, getRelated, totalStock } from '../data/products';
import { formatPrice } from '../lib/format';
import { imageSrcSet } from '../lib/images';
import { useCart } from '../store/cart';
import { pushToast } from '../lib/toast';
import ProductCard from '../components/ProductCard';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

export default function Product() {
  const { slug } = useParams<{ slug: string }>();
  const product = slug ? getProductBySlug(slug) : undefined;

  usePageMeta({
    title: product ? `${product.name} — ${product.category}` : 'Product',
    description: product ? product.description.slice(0, 158) : undefined,
  });
  const addLine = useCart((s) => s.addLine);
  const navigate = useNavigate();

  const [size, setSize] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [added, setAdded] = useState(false);

  const related = useMemo(
    () => (product ? getRelated(product) : []),
    [product],
  );

  if (!product) {
    return <Navigate to="/shop" replace />;
  }

  const soldOut = totalStock(product) === 0;
  const selectedVariant = size
    ? product.variants.find((v) => v.size === size)
    : undefined;

  /** Adds the selected size to the cart. Returns false when validation fails. */
  const addSelectedSize = (): boolean => {
    if (!size || !selectedVariant || selectedVariant.stock === 0) {
      setSizeError(true);
      return false;
    }
    setSizeError(false);
    addLine(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        image: product.image,
        size,
        priceMinor: product.priceMinor,
      },
      1,
    );
    return true;
  };

  const handleAdd = () => {
    if (!addSelectedSize()) return;
    setAdded(true);
    pushToast(`${product.name} (size ${size}) added to cart.`, 'ok');
    window.setTimeout(() => setAdded(false), 2200);
  };

  /** Buy now must put the garment in the bag before opening checkout. */
  const handleBuyNow = () => {
    if (!addSelectedSize()) return;
    navigate('/checkout');
  };

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 2.5rem)' }}>
      <Link
        to="/shop"
        className="row muted"
        style={{
          fontSize: '0.85rem',
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          padding: '0.4rem 0',
          width: 'fit-content',
        }}
      >
        <ArrowLeft size={15} aria-hidden="true" /> Back to shop
      </Link>

      <div className="pdp-grid mt-3">
        <div className="pdp-media">
          <img
            src={product.image}
            srcSet={imageSrcSet(product.image)}
            sizes="(max-width: 900px) 92vw, 560px"
            alt={product.alt}
            width={1400}
            height={1400}
            fetchPriority="high"
            decoding="async"
          />
        </div>

        <div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <span className="chip">{product.category}</span>
            {product.limited && <span className="chip chip--aura">Limited run</span>}
            {soldOut && <span className="chip chip--gold">Sold out</span>}
          </div>

          <h1 className="display mt-2" style={{ fontSize: 'clamp(2rem, 5vw, 3.2rem)', margin: '1rem 0 0.4rem' }}>
            {product.name}
          </h1>
          <p className="editorial" style={{ fontSize: '1.35rem', color: 'var(--aura-soft)', margin: '0 0 1rem' }}>
            {product.tagline}
          </p>

          <p style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 1.4rem' }}>
            {formatPrice(product.priceMinor)}
            {product.compareAtMinor && (
              <span className="muted" style={{ fontSize: '1rem', fontWeight: 400, marginLeft: '0.7rem', textDecoration: 'line-through' }}>
                {formatPrice(product.compareAtMinor)}
              </span>
            )}
          </p>

          <p className="lede" style={{ fontSize: '1rem' }}>{product.description}</p>

          <div className="mt-3">
            <div className="spread" style={{ marginBottom: '0.6rem' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--bone-dim)' }}>
                Select size
              </span>
              <span className="muted" style={{ fontSize: '0.8rem' }}>
                {soldOut ? 'All sizes sold out' : `${totalStock(product)} remaining in this run`}
              </span>
            </div>
            <div className="size-row" role="radiogroup" aria-label="Size">
              {product.variants.map((variant) => {
                const isOut = variant.stock === 0;
                return (
                  <button
                    key={variant.size}
                    type="button"
                    role="radio"
                    aria-checked={size === variant.size}
                    disabled={isOut}
                    className={`size-btn${size === variant.size ? ' is-selected' : ''}${isOut ? ' is-soldout' : ''}`}
                    onClick={() => {
                      setSize(variant.size);
                      setSizeError(false);
                    }}
                  >
                    {variant.size}
                  </button>
                );
              })}
            </div>
            {sizeError && (
              <p className="field-error mt-1" role="alert">
                Please select an available size.
              </p>
            )}
            <p className="fit-note">
              Cut oversized — size down for a regular fit.
              <Link to="/story#size-guide">Size guide</Link>
            </p>
          </div>

          <div className="row mt-3" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-aura"
              onClick={handleAdd}
              disabled={soldOut}
              style={{ flex: '1 1 220px' }}
            >
              {added ? (
                <>
                  <Check size={16} aria-hidden="true" /> Added to cart
                </>
              ) : (
                <>
                  <ShoppingBag size={16} aria-hidden="true" />
                  {soldOut ? 'Sold out' : 'Add to cart'}
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleBuyNow}
              disabled={soldOut}
              style={{ flex: '1 1 160px' }}
            >
              Buy now
            </button>
          </div>

          <ul className="mt-3" style={{ listStyle: 'none', padding: 0, margin: '1.6rem 0 0', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {product.details.map((detail) => (
              <li key={detail} className="row" style={{ gap: '0.6rem', color: 'var(--bone-dim)', fontSize: '0.92rem' }}>
                <Check size={15} color="var(--aura)" aria-hidden="true" /> {detail}
              </li>
            ))}
          </ul>

          <div className="stack mt-4">
            <p className="row muted" style={{ fontSize: '0.88rem', margin: 0 }}>
              <Truck size={16} aria-hidden="true" />
              Free tracked shipping over ₹9,999 · 14-day size exchanges
            </p>
            <p className="row muted" style={{ fontSize: '0.88rem', margin: 0 }}>
              <ShieldCheck size={16} aria-hidden="true" />
              Secure checkout · Limited runs are never restocked
            </p>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-4" aria-labelledby="related-heading">
          <Reveal>
            <h2 id="related-heading" className="display h-section mb-3">
              Complete the aura
            </h2>
          </Reveal>
          <div className="product-grid">
            {related.map((item, i) => (
              <Reveal key={item.id} delay={i * 80}>
                <ProductCard product={item} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
