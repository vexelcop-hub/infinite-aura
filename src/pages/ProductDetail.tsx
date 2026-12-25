import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { PRODUCTS, type Product } from '../data/products';
import { useCart } from '../context/CartContext';
import { inr } from '../utils/format';
import { navigate, shopUrl } from '../utils/router';
import { ProductCard } from '../components/ProductCard';
import { Reveal } from '../components/Reveal';

function Accordion({ title, children, open, onToggle }: { title: string; children: React.ReactNode; open: boolean; onToggle: () => void }) {
  return (
    <div className="accordion__item">
      <button type="button" className="accordion__btn" onClick={onToggle} aria-expanded={open}>
        {title}
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3 }}>
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div className="accordion__body">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ProductDetail({ id }: { id: string }) {
  const product: Product | undefined = PRODUCTS.find((p) => p.id === id);
  const { add } = useCart();
  const [imgIndex, setImgIndex] = useState(0);
  const [size, setSize] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [qty, setQtyLocal] = useState(1);
  const [showGuide, setShowGuide] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>('details');

  useEffect(() => {
    setImgIndex(0);
    setSize(null);
    setSizeError(false);
    setQtyLocal(1);
  }, [id]);

  const related = useMemo(() => {
    if (!product) return [];
    const sameCollection = PRODUCTS.filter((p) => p.id !== product.id && p.collection === product.collection);
    const rest = PRODUCTS.filter((p) => p.id !== product.id && p.collection !== product.collection);
    return [...sameCollection, ...rest].slice(0, 4);
  }, [product]);

  if (!product) {
    return (
      <main className="section" style={{ textAlign: 'center' }}>
        <p className="eyebrow eyebrow--olive" style={{ justifyContent: 'center' }}>
          404
        </p>
        <h1 style={{ fontSize: 'clamp(2rem, 6vw, 3.6rem)', fontWeight: 800, textTransform: 'uppercase', margin: '16px 0' }}>
          That piece has shifted away
        </h1>
        <p style={{ color: 'var(--ink-60)', marginBottom: 28 }}>
          We couldn’t find this product — it may have sold out or moved collections.
        </p>
        <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
          Back to Shop
        </button>
      </main>
    );
  }

  const off = product.compareAt ? Math.round(((product.compareAt - product.price) / product.compareAt) * 100) : 0;
  const needsSize = product.sizes.length > 1;

  const handleAdd = (buyNow = false) => {
    if (needsSize && !size) {
      setSizeError(true);
      document.getElementById('size-options')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    add(product, size ?? product.defaultSize, qty);
    if (buyNow) navigate('/checkout');
  };

  const toggle = (key: string) => setOpenSection((cur) => (cur === key ? null : key));

  return (
    <main>
      <nav className="crumbs" aria-label="Breadcrumb">
        <button type="button" onClick={() => navigate('/')}>Home</button>
        <span className="sep">/</span>
        <button type="button" onClick={() => navigate('/shop')}>Shop</button>
        <span className="sep">/</span>
        <button type="button" onClick={() => navigate(shopUrl({ collection: product.collection }).replace('#', ''))}>
          {product.collectionLabel}
        </button>
        <span className="sep">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <div className="pdp">
        <div className="pdp__gallery">
          <div className="pdp__main">
            <AnimatePresence mode="wait">
              <motion.img
                key={product.gallery[imgIndex]}
                src={product.gallery[imgIndex]}
                alt={`${product.alt} — view ${imgIndex + 1}`}
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              />
            </AnimatePresence>
            {product.badge && <span className="tag tag--dark">{product.badge}</span>}
            {off > 0 && <span className="tag tag--olive">−{off}% today</span>}
          </div>
          <div className="pdp__thumbs" role="tablist" aria-label="Product images">
            {product.gallery.map((g, i) => (
              <button
                key={g + i}
                type="button"
                role="tab"
                aria-selected={imgIndex === i}
                aria-label={`View image ${i + 1}`}
                className={`pdp__thumb ${imgIndex === i ? 'pdp__thumb--active' : ''}`}
                onClick={() => setImgIndex(i)}
              >
                <img src={g} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </div>

        <div className="pdp__info">
          <p className="eyebrow eyebrow--olive">
            {product.collectionLabel} · {product.category}
          </p>
          <h1>{product.name}</h1>
          <p className="pdp__rating">
            <span className="stars" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={15}
                  fill={i < Math.round(product.rating) ? 'currentColor' : 'none'}
                  strokeWidth={1.6}
                />
              ))}
            </span>
            <span>
              <strong style={{ color: 'var(--obsidian)' }}>{product.rating.toFixed(1)}</strong> · {product.reviews} reviews
            </span>
            <span aria-hidden="true">·</span>
            <span>{product.color}</span>
          </p>

          <div className="pdp__price-row">
            <p className="pdp__price">
              {inr(product.price)}
              {product.compareAt && <s>{inr(product.compareAt)}</s>}
            </p>
            {off > 0 && <span className="tag tag--olive" style={{ position: 'static' }}>Save {off}%</span>}
          </div>
          <p className="pdp__tax">MRP inclusive of all taxes · EMI &amp; COD at checkout</p>

          <p className="pdp__desc">{product.description}</p>

          <div id="size-options">
            <div className="size-head">
              <span>
                Size {size ? <span style={{ color: 'var(--olive)' }}>— {size}</span> : needsSize ? '— select' : ''}
              </span>
              {needsSize && product.sizes.includes('M') && (
                <button type="button" className="size-guide-btn" onClick={() => setShowGuide((v) => !v)} aria-expanded={showGuide}>
                  <Ruler size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  Size guide
                </button>
              )}
            </div>
            <div className="size-row" role="radiogroup" aria-label="Choose a size" aria-invalid={sizeError}>
              {product.sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={size === s}
                  className={`size-btn ${size === s ? 'size-btn--active' : ''}`}
                  onClick={() => {
                    setSize(s);
                    setSizeError(false);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            {sizeError && (
              <p className="form-error" role="alert">
                Please choose a size first.
              </p>
            )}
            <AnimatePresence initial={false}>
              {showGuide && (
                <motion.div
                  className="size-guide"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  style={{ overflow: 'hidden' }}
                >
                  <strong style={{ color: 'var(--obsidian)' }}>Size guide (inches)</strong>
                  <table>
                    <thead>
                      <tr>
                        <th>Size</th>
                        <th>Chest</th>
                        <th>Length</th>
                        <th>Shoulder</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td>XS</td><td>38</td><td>26.5</td><td>17.5</td></tr>
                      <tr><td>S</td><td>40</td><td>27.5</td><td>18</td></tr>
                      <tr><td>M</td><td>42</td><td>28.5</td><td>18.5</td></tr>
                      <tr><td>L</td><td>44</td><td>29</td><td>19</td></tr>
                      <tr><td>XL</td><td>46</td><td>29.5</td><td>19.5</td></tr>
                      <tr><td>XXL</td><td>48</td><td>30</td><td>20</td></tr>
                    </tbody>
                  </table>
                  <p style={{ marginTop: 8 }}>Between sizes? Aura fits are generous — size down for a cleaner drape.</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="qty-row">
            <span>Qty</span>
            <div className="qty qty--lg" aria-label="Quantity">
              <button type="button" onClick={() => setQtyLocal((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
                <Minus size={15} />
              </button>
              <span aria-live="polite">{qty}</span>
              <button type="button" onClick={() => setQtyLocal((q) => Math.min(9, q + 1))} aria-label="Increase quantity">
                <Plus size={15} />
              </button>
            </div>
            <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>
              {product.price >= 4999 ? 'Qualifies for free shipping' : `Add ${inr(4999 - product.price)} more for free shipping`}
            </span>
          </div>

          <div className="pdp__buy">
            <button type="button" className="btn btn--dark" onClick={() => handleAdd(false)}>
              <ShoppingBag size={16} /> Add to Bag — {inr(product.price * qty)}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => handleAdd(true)}>
              Buy Now
            </button>
          </div>

          <div className="pdp__perks">
            <div>
              <Truck size={19} />
              <strong>Ships in 24–48h</strong>
              From our Mumbai studio, tracked pan-India.
            </div>
            <div>
              <RotateCcw size={19} />
              <strong>7-day returns</strong>
              Easy exchange or refund, prepaid pickup.
            </div>
            <div>
              <ShieldCheck size={19} />
              <strong>Quality checked</strong>
              Every piece inspected before it leaves.
            </div>
          </div>

          <div className="accordion">
            <Accordion title="Details & Fabric" open={openSection === 'details'} onToggle={() => toggle('details')}>
              <ul>
                {product.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </Accordion>
            <Accordion title="Shipping & Returns" open={openSection === 'shipping'} onToggle={() => toggle('shipping')}>
              <p>
                Dispatched within 24–48 hours from Mumbai. Delivery in 3–5 business days across
                India; metro delivery in 2–3. Free shipping on orders over ₹4,999, otherwise a
                flat ₹149. Not feeling it? Return or exchange within 7 days — we’ll arrange the
                pickup.
              </p>
            </Accordion>
            <Accordion title="Care" open={openSection === 'care'} onToggle={() => toggle('care')}>
              <p>
                Wash cold, inside out, with similar colours. Hang dry in shade — Indian sun is
                beautiful but unforgiving on indigo. For denim: wash rarely, spot-clean often,
                earn the fade.
              </p>
            </Accordion>
          </div>
        </div>
      </div>

      <section className="section" style={{ paddingTop: 0 }} aria-labelledby="related-title">
        <div className="wrap">
          <div className="section-head">
            <div>
              <Reveal>
                <p className="eyebrow eyebrow--olive">Complete the Aura</p>
                <h2 id="related-title">
                  <LineRevealText text="You may also" />{' '}
                  <span className="thin">shift into</span>
                </h2>
              </Reveal>
            </div>
            <button type="button" className="btn btn--ghost" onClick={() => navigate(shopUrl({ collection: product.collection }).replace('#', ''))}>
              More {product.collectionLabel}
            </button>
          </div>
          <div className="grid-products">
            {related.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function LineRevealText({ text }: { text: string }) {
  return <>{text}</>;
}
