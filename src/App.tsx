import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { CartProvider } from './context/CartContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { Home } from './pages/Home';
import { Shop } from './pages/Shop';
import { ProductDetail } from './pages/ProductDetail';
import { Checkout } from './pages/Checkout';
import { Story } from './pages/Story';
import { parseRoute, type Route } from './utils/router';

function routeKey(route: Route): string {
  switch (route.name) {
    case 'shop':
      return `shop-${route.collection ?? ''}-${route.category ?? ''}-${route.search ?? ''}`;
    case 'product':
      return `product-${route.id}`;
    default:
      return route.name;
  }
}

function Shell() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  const onHash = useCallback(() => {
    setRoute(parseRoute(window.location.hash));
  }, []);

  useEffect(() => {
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [onHash]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [routeKey(route)]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header route={route} />
      <div id="main">
        <AnimatePresence mode="wait">
          <motion.div
            key={routeKey(route)}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {route.name === 'home' && <Home />}
            {route.name === 'shop' && (
              <Shop collection={route.collection} category={route.category} search={route.search} />
            )}
            {route.name === 'product' && <ProductDetail id={route.id} />}
            {route.name === 'checkout' && <Checkout />}
            {route.name === 'story' && <Story />}
          </motion.div>
        </AnimatePresence>
      </div>
      <Footer />
      <CartDrawer />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <CartProvider>
        <Shell />
      </CartProvider>
    </MotionConfig>
  );
}
