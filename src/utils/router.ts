export type Route =
  // 'home' is the immersive world (WorldPreview) at the root URL.
  | { name: 'home' }
  | { name: 'shop'; collection?: string; category?: string; search?: string }
  | { name: 'product'; id: string }
  | { name: 'checkout' }
  | { name: 'story' };

export function parseRoute(hash: string): Route {
  // Strip any secondary fragment (#/story#philosophy): the router owns the
  // first '#', in-page anchors live after the second. Without this the
  // segment parses as 'story#philosophy' and falls through to home.
  const raw = (hash.replace(/^#/, '') || '/').split('#')[0] || '/';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs ?? '');
  const segments = path.split('/').filter(Boolean);

  if (segments[0] === 'shop') {
    return {
      name: 'shop',
      collection: params.get('collection') ?? undefined,
      category: params.get('category') ?? undefined,
      search: params.get('q') ?? undefined,
    };
  }
  if (segments[0] === 'product' && segments[1]) {
    return { name: 'product', id: decodeURIComponent(segments[1]) };
  }
  if (segments[0] === 'checkout') return { name: 'checkout' };
  if (segments[0] === 'story') return { name: 'story' };
  // Default: the immersive world homepage at /. Legacy hashes
  // (#/classic, #/world-preview) fall through to home — the retired
  // experiences are gone, old links just land on the world.
  return { name: 'home' };
}

export function navigate(to: string) {
  const target = to.startsWith('#') ? to : `#${to.startsWith('/') ? to : `/${to}`}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}

export function shopUrl(opts: { collection?: string; category?: string; q?: string } = {}) {
  const p = new URLSearchParams();
  if (opts.collection) p.set('collection', opts.collection);
  if (opts.category) p.set('category', opts.category);
  if (opts.q) p.set('q', opts.q);
  const qs = p.toString();
  return `#/shop${qs ? `?${qs}` : ''}`;
}
