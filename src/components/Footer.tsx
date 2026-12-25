import { Link } from 'react-router-dom';
import { env } from '../lib/env';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Link to="/" className="brand-mark" aria-label="INFINITE AURA home">
              <span className="brand-mark__ring" aria-hidden="true" />
              <span>
                INFINITE AURA<sup style={{ fontSize: '0.55em' }}>®</sup>
              </span>
            </Link>
            <p className="muted mt-2" style={{ maxWidth: '34ch' }}>
              Clothing beyond the ordinary. Limited-run garments engineered as wearable aura.
            </p>
            <p className="editorial mt-2" style={{ color: 'var(--aura-soft)' }}>
              Enter the world. Wear the infinite.
            </p>
          </div>

          <nav aria-label="Shop">
            <h4>Shop</h4>
            <ul>
              <li><Link to="/shop">All garments</Link></li>
              <li><Link to="/shop?category=Outerwear">Outerwear</Link></li>
              <li><Link to="/shop?category=Fleece">Fleece</Link></li>
              <li><Link to="/shop?category=Tees">Tees</Link></li>
              <li><Link to="/shop?category=Bottoms">Bottoms</Link></li>
            </ul>
          </nav>

          <nav aria-label="House">
            <h4>House</h4>
            <ul>
              <li><Link to="/experience">The Experience</Link></li>
              <li><Link to="/story">Our Story</Link></li>
              <li><Link to="/orders">Order history</Link></li>
              <li><Link to="/account">Account</Link></li>
            </ul>
          </nav>

          <nav aria-label="Care">
            <h4>Care</h4>
            <ul>
              <li><Link to="/story">Shipping &amp; returns</Link></li>
              <li><Link to="/story">Size guide</Link></li>
              <li><Link to="/story">Garment care</Link></li>
              <li><Link to="/story">Contact the house</Link></li>
            </ul>
          </nav>
        </div>

        <hr className="divider mt-4" />
        <div className="spread mt-3" style={{ flexWrap: 'wrap' }}>
          <p className="muted" style={{ fontSize: '0.82rem', margin: 0 }}>
            © {new Date().getFullYear()} {env.storeName}. All rights reserved.
          </p>
          <p className="muted" style={{ fontSize: '0.82rem', margin: 0 }}>
            {env.demoMode ? 'Demo mode — payments not yet live.' : 'Secure checkout via Razorpay.'}
          </p>
        </div>
      </div>
    </footer>
  );
}
