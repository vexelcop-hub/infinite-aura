import { describe, expect, it } from 'vitest';
import { navigate, parseRoute, shopUrl } from './router';

describe('parseRoute', () => {
  it('parses the portal home for empty and root hashes', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/nonsense')).toEqual({ name: 'home' });
  });

  it('parses static routes', () => {
    expect(parseRoute('#/classic')).toEqual({ name: 'classic' });
    expect(parseRoute('#/checkout')).toEqual({ name: 'checkout' });
    expect(parseRoute('#/story')).toEqual({ name: 'story' });
  });

  it('parses shop collection/category/search params', () => {
    expect(parseRoute('#/shop')).toEqual({ name: 'shop' });
    expect(
      parseRoute('#/shop?collection=denim&category=Jeans&q=raw'),
    ).toEqual({ name: 'shop', collection: 'denim', category: 'Jeans', search: 'raw' });
  });

  it('parses product ids, including encoded ones', () => {
    expect(parseRoute('#/product/eclipse-oversized-tee')).toEqual({
      name: 'product',
      id: 'eclipse-oversized-tee',
    });
    expect(parseRoute('#/product/a%20b')).toEqual({ name: 'product', id: 'a b' });
  });

  it('strips secondary in-page fragments instead of falling through to home (M26 regression)', () => {
    // Footer "Philosophy" navigates to #/story#philosophy; the router must
    // still resolve the story route, not the portal.
    expect(parseRoute('#/story#philosophy')).toEqual({ name: 'story' });
    expect(parseRoute('#/product/x#details')).toEqual({ name: 'product', id: 'x' });
  });
});

describe('shopUrl', () => {
  it('routes the isolated world preview without touching home', () => {
    expect(parseRoute('#/world-preview')).toEqual({ name: 'world-preview' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/world-preview#intro')).toEqual({ name: 'world-preview' });
  });

  it('builds bare and parameterised shop hashes', () => {
    expect(shopUrl()).toBe('#/shop');
    expect(shopUrl({ collection: 'gym' })).toBe('#/shop?collection=gym');
    expect(shopUrl({ category: 'Jeans', q: 'raw denim' })).toContain('category=Jeans');
    expect(shopUrl({ q: 'raw denim' })).toContain('q=raw+denim');
  });
});

describe('navigate', () => {
  it('sets the location hash with a leading slash', () => {
    navigate('/shop');
    expect(window.location.hash).toBe('#/shop');
    navigate('checkout');
    expect(window.location.hash).toBe('#/checkout');
  });
});
