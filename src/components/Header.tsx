import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useCart, selectItemCount } from '../store/cart';
import { useAuth } from '../store/auth';
import { env } from '../lib/env';

const LINKS = [
  { to: '/shop', label: 'Shop' },
  { to: '/experience', label: 'Experience' },
  { to: '/story', label: 'Story' },
  { to: '/orders', label: 'Orders' },
];

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const itemCount = useCart(selectItemCount);
  const openDrawer = useCart((s) => s.openDrawer);
  const user = useAuth((s) => s.user);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="wrap site-header__inner">
        <Link to="/" className="brand-mark" aria-label="INFINITE AURA home">
          <span className="brand-mark__ring" aria-hidden="true" />
          <span>
            INFINITE AURA<sup style={{ fontSize: '0.55em' }}>®</sup>
          </span>
        </Link>

        <nav aria-label="Primary">
          <ul className={`nav-links${menuOpen ? ' is-open' : ''}`}>
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  className={({ isActive }) => (isActive ? 'is-active' : '')}
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
            <li>
              <NavLink to="/account" className={({ isActive }) => (isActive ? 'is-active' : '')}>
                {user ? 'Account' : 'Sign in'}
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="header-actions">
          <Link to="/shop" className="icon-btn icon-btn--search" aria-label="Search the shop">
            <Search size={19} strokeWidth={1.8} />
          </Link>
          <Link
            to="/account"
            className="icon-btn icon-btn--account"
            aria-label={user ? 'Your account' : 'Sign in'}
          >
            <User size={19} strokeWidth={1.8} />
          </Link>
          <button
            type="button"
            className="icon-btn"
            onClick={openDrawer}
            aria-label={`Open cart, ${itemCount} item${itemCount === 1 ? '' : 's'}`}
          >
            <ShoppingBag size={19} strokeWidth={1.8} />
            {itemCount > 0 && (
              <span className="cart-count" aria-hidden="true">
                {itemCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {env.demoMode && (
        <span className="sr-only">Demo mode: backend services are not configured.</span>
      )}
    </header>
  );
}
