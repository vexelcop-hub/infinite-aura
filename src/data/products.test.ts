import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  COLLECTIONS,
  FREE_SHIPPING_THRESHOLD,
  PRODUCTS,
  SHIPPING_FEE,
} from './products';

// Catalogue integrity gate (M26): the data file is the store's source of
// truth, so malformed entries must fail tests, not reach customers.
describe('catalogue integrity', () => {
  it('has 16 products with unique ids', () => {
    expect(PRODUCTS).toHaveLength(16);
    const ids = PRODUCTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every product has a positive price and a sane compare-at', () => {
    for (const p of PRODUCTS) {
      expect(p.price, p.id).toBeGreaterThan(0);
      expect(Number.isInteger(p.price), p.id).toBe(true);
      if (p.compareAt !== undefined) {
        expect(p.compareAt, p.id).toBeGreaterThan(p.price);
      }
    }
  });

  it('every default size is selectable and size lists have no duplicates', () => {
    for (const p of PRODUCTS) {
      expect(p.sizes.length, p.id).toBeGreaterThan(0);
      expect(p.sizes, p.id).toContain(p.defaultSize);
      expect(new Set(p.sizes).size, p.id).toBe(p.sizes.length);
    }
  });

  it('galleries are non-empty and include the primary image', () => {
    for (const p of PRODUCTS) {
      expect(p.gallery.length, p.id).toBeGreaterThan(0);
      expect(p.gallery, p.id).toContain(p.image);
    }
  });

  it('collection and category references resolve', () => {
    const collectionIds = COLLECTIONS.map((c) => c.id);
    for (const p of PRODUCTS) {
      expect(collectionIds, p.id).toContain(p.collection);
      expect(CATEGORIES, p.id).toContain(p.category);
      const collection = COLLECTIONS.find((c) => c.id === p.collection);
      expect(p.collectionLabel.toLowerCase(), p.id).toBe(collection?.name.toLowerCase());
    }
    expect(CATEGORIES[0]).toBe('All');
    expect(COLLECTIONS).toHaveLength(4);
  });

  it('all products and collections carry image alt text', () => {
    for (const p of PRODUCTS) expect(p.alt.trim().length, p.id).toBeGreaterThan(0);
    for (const c of COLLECTIONS) expect(c.alt.trim().length, c.id).toBeGreaterThan(0);
  });

  it('every referenced image file exists under public/', () => {
    const publicDir = join(process.cwd(), 'public');
    const referenced = new Set<string>();
    for (const p of PRODUCTS) {
      referenced.add(p.image);
      p.gallery.forEach((g) => referenced.add(g));
    }
    COLLECTIONS.forEach((c) => referenced.add(c.image));
    for (const path of referenced) {
      expect(existsSync(join(publicDir, path)), path).toBe(true);
    }
  });

  it('shipping constants match the established business rules', () => {
    expect(FREE_SHIPPING_THRESHOLD).toBe(4999);
    expect(SHIPPING_FEE).toBe(149);
  });
});
