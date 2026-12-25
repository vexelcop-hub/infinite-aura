import { Instagram, Twitter, Youtube } from 'lucide-react';
import { navigate, shopUrl } from '../utils/router';

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="footer">
      <div className="footer__top">
        <div className="footer__brand">
          <p className="footer__logo">
            INFINITE AURA<sup>®</sup>
          </p>
          <p className="footer__tag">NOT JUST WHAT YOU WEAR. WHAT YOU BECOME.</p>
          <p className="footer__blurb">
            An independent label designed in India — heavyweight streetwear, training
            essentials, honest denim and accessories with intent.
          </p>
          <div className="footer__socials">
            <a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="INFINITE AURA on Instagram">
              <Instagram size={18} />
            </a>
            <a href="https://x.com" target="_blank" rel="noreferrer" aria-label="INFINITE AURA on X (Twitter)">
              <Twitter size={18} />
            </a>
            <a href="https://youtube.com" target="_blank" rel="noreferrer" aria-label="INFINITE AURA on YouTube">
              <Youtube size={18} />
            </a>
          </div>
        </div>

        <nav className="footer__col" aria-label="Shop">
          <h3>Shop</h3>
          <button type="button" onClick={() => navigate(shopUrl({}).replace('#', ''))}>Shop All</button>
          <button type="button" onClick={() => navigate(shopUrl({ collection: 'streetwear' }).replace('#', ''))}>Streetwear</button>
          <button type="button" onClick={() => navigate(shopUrl({ collection: 'gym' }).replace('#', ''))}>Gym Culture</button>
          <button type="button" onClick={() => navigate(shopUrl({ collection: 'denim' }).replace('#', ''))}>Denim</button>
          <button type="button" onClick={() => navigate(shopUrl({ collection: 'accessories' }).replace('#', ''))}>Accessories</button>
        </nav>

        <nav className="footer__col" aria-label="Brand">
          <h3>The Aura</h3>
          <button type="button" onClick={() => navigate('/story')}>Our Story</button>
          <button type="button" onClick={() => navigate('/story#philosophy')}>Philosophy</button>
          <button type="button" onClick={() => navigate('/checkout')}>Checkout</button>
        </nav>

        <div className="footer__col">
          <h3>Good to know</h3>
          <p>Free shipping over ₹4,999</p>
          <p>Returns within 7 days</p>
          <p>Dispatched from our studio</p>
          <p>support@infiniteaura.in</p>
        </div>
      </div>

      <div className="footer__mega" aria-hidden="true">
        AURA<sup>®</sup>
      </div>

      <div className="footer__bottom">
        <p>© {year} INFINITE AURA®. All rights reserved.</p>
        <p className="footer__demo">
          INFINITE AURA® — Discover your aura. Define your presence.
        </p>
        <p>Designed in India.</p>
      </div>
    </footer>
  );
}
