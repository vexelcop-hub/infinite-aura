import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { COLLECTIONS } from '../data/products';
import { navigate, shopUrl, type Route } from '../utils/router';

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export function Header({ route }: { route: Route }) {
  const { count, openCart } = useCart();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [route]);

  const goCollections = () => {
    if (route.name === 'classic') {
      document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      // The portal is home now; the classic editorial homepage (with the
      // collections section) lives at #/classic.
      navigate('/classic');
      setTimeout(
        () => document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' }),
        450,
      );
    }
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(shopUrl({ q: query.trim() }).replace('#', ''));
  };

  return (
    <>
      {/* role="region" puts the announcement bar inside a labelled
          landmark (axe 'region' rule); it sits outside <header> so the
          sticky bar height/behaviour is unchanged. */}
      <div className="announce" role="region" aria-label="Site announcement">
        <p>Complimentary shipping across India on orders over ₹4,999 · COD available</p>
      </div>
      <header className={`header ${scrolled ? 'header--scrolled' : ''}`}>
        <div className="header__inner">
          <button
            type="button"
            className="icon-btn header__menu-btn"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <nav className="header__nav" aria-label="Primary">
            <button type="button" className="nav-link" onClick={goCollections}>
              Collections
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => navigate('/shop')}
              aria-current={route.name === 'shop' ? 'page' : undefined}
            >
              Shop
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => navigate('/story')}
              aria-current={route.name === 'story' ? 'page' : undefined}
            >
              Our Story
            </button>
          </nav>

          <button
            type="button"
            className="brand"
            onClick={() => navigate('/')}
            aria-label="INFINITE AURA home"
          >
            INFINITE&nbsp;AURA<sup>®</sup>
          </button>

          <div className="header__actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products"
              aria-expanded={searchOpen}
              aria-controls="header-search"
            >
              <Search size={20} />
            </button>
            <button type="button" className="icon-btn cart-btn" onClick={openCart} aria-label={`Open bag, ${count} ${count === 1 ? 'item' : 'items'}`}>
              <ShoppingBag size={20} />
              <AnimatePresence>
                {count > 0 && (
                  <motion.span
                    key={count}
                    className="cart-count"
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                  >
                    {count}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>

        <AnimatePresence>
          {searchOpen && (
            <motion.form
              id="header-search"
              className="header-search"
              onSubmit={submitSearch}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="header-search__inner">
                <Search size={18} aria-hidden />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search tees, denim, chains…"
                  aria-label="Search products"
                />
                <button type="submit" className="btn btn--dark btn--sm">
                  Search
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              id="mobile-nav"
              className="mobile-nav"
              aria-label="Mobile"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <button type="button" onClick={goCollections}>
                Collections <span>01</span>
              </button>
              <button type="button" onClick={() => navigate('/shop')}>
                Shop All <span>02</span>
              </button>
              <button type="button" onClick={() => navigate('/story')}>
                Our Story <span>03</span>
              </button>
              {COLLECTIONS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="mobile-nav__sub"
                    onClick={() => navigate(shopUrl({ collection: c.id }).replace('#', ''))}
                  >
                    {titleCase(c.name)}
                  </button>
                ))}
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}
