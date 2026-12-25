import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// React Testing Library auto-cleanup needs globals; wire it explicitly.
afterEach(() => {
  cleanup();
  localStorage.clear();
  window.location.hash = '';
});

// --- jsdom stubs for browser APIs the UI uses --------------------------------
// IntersectionObserver: report every observed element as intersecting so
// framer-motion whileInView animations settle immediately in tests.
class IntersectionObserverStub {
  constructor(private cb: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.cb(
      [{ isIntersecting: true, target, intersectionRatio: 1 } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  get root() {
    return null;
  }
  get rootMargin() {
    return '0px';
  }
  get thresholds() {
    return [0];
  }
}
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof window !== 'undefined') {
  window.IntersectionObserver =
    IntersectionObserverStub as unknown as typeof IntersectionObserver;
  window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  window.matchMedia =
    window.matchMedia ??
    ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
}
