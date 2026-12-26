import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { CartProvider } from './context/CartContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { Shop } from './pages/Shop';
import { ProductDetail } from './pages/ProductDetail';
import { Checkout } from './pages/Checkout';
import { Story } from './pages/Story';
import { parseRoute, type Route } from './utils/router';

// The immersive world is the homepage at /. Lazy-loaded so the
// shop/story routes stay lean (Three.js ships only in this chunk).
const WorldPreview = lazy(() =>
  import('./world/WorldPreview').then((m) => ({ default: m.WorldPreview })),
);

function WorldBoot() {
  return (
    <div
      aria-label="Loading the world"
      style={{
        position: 'fixed',
        inset: 0,
        background: '#EAE8E1',
        color: '#252525',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
      }}
    >
      <p style={{ margin: 0, fontWeight: 700, letterSpacing: '0.18em' }}>
        INFINITE&nbsp;AURA<sup>®</sup>
      </p>
      <p
        style={{
          margin: 0,
          fontSize: 12,
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
        }}
      >
        Opening the threshold
      </p>
    </div>
  );
}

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

  const isWorld = route.name === 'home';

  return (
    <>
      {!isWorld && (
        <a className="skip-link" href="#main">
          Skip to content
        </a>
      )}
      {!isWorld && <Header route={route} />}
      {isWorld ? (
        /* The world renders outside any transformed wrapper so its fixed
           WebGL canvas always tracks the viewport. */
        <Suspense fallback={<WorldBoot />}>
          <WorldPreview />
        </Suspense>
      ) : (
        <div id="main">
          <AnimatePresence mode="wait">
            <motion.div
              key={routeKey(route)}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              {route.name === 'shop' && (
                <Shop collection={route.collection} category={route.category} search={route.search} />
              )}
              {route.name === 'product' && <ProductDetail id={route.id} />}
              {route.name === 'checkout' && <Checkout />}
              {route.name === 'story' && <Story />}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
      {!isWorld && <Footer />}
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
