import { describe, it, expect } from 'vitest';
import { PRODUCTS, getProductBySlug, getRelated, totalStock } from './products';

describe('catalogue', () => {
  it('has unique ids and slugs', () => {
    const ids = PRODUCTS.map((p) => p.id);
    const slugs = PRODUCTS.map((p) => p.slug);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('every product has an image, description and variants', () => {
    for (const product of PRODUCTS) {
      expect(product.image.startsWith('/images/')).toBe(true);
      expect(product.description.length).toBeGreaterThan(40);
      expect(product.variants.length).toBeGreaterThan(0);
      expect(product.priceMinor).toBeGreaterThan(0);
    }
  });

  it('resolves products by slug', () => {
    expect(getProductBySlug('void-hoodie')?.name).toBe('Void Hoodie');
    expect(getProductBySlug('does-not-exist')).toBeUndefined();
  });

  it('returns related products excluding itself', () => {
    const product = PRODUCTS[0];
    const related = getRelated(product, 4);
    expect(related).toHaveLength(4);
    expect(related.some((p) => p.id === product.id)).toBe(false);
  });

  it('computes total stock', () => {
    expect(totalStock(PRODUCTS[0])).toBeGreaterThan(0);
  });
});
