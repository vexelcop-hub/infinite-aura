/**
 * Per-route document metadata.
 *
 * The app is a single-page app, so `index.html` only carries the default
 * title/description. This hook keeps the browser tab, history entries and
 * (for crawlers that execute JS) the document head in sync with the route.
 */
import { useEffect } from 'react';

const SITE = 'INFINITE AURA®';
const DEFAULT_DESCRIPTION =
  'INFINITE AURA® is a luxury-meets-streetwear clothing house. Limited-run garments engineered as wearable aura — hoodies, outerwear, tees and essentials. Shop the collection.';

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export interface PageMeta {
  title: string;
  description?: string;
  /** Product pages may not be indexed until the catalogue is live. */
  noindex?: boolean;
}

export function usePageMeta({ title, description = DEFAULT_DESCRIPTION, noindex }: PageMeta) {
  useEffect(() => {
    const fullTitle = title.includes(SITE) ? title : `${title} — ${SITE}`;
    document.title = fullTitle;

    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    setMeta('meta[name="robots"]', 'name', 'robots', noindex ? 'noindex,nofollow' : 'index,follow');
  }, [title, description, noindex]);
}
