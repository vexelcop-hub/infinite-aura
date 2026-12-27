import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartProvider } from '../context/CartContext';
import { COLLECTIONS, PRODUCTS } from '../data/products';
import { DestinationEditorial } from './DestinationEditorial';
import { GarmentReveal, garmentById } from './GarmentReveal';

const FEATURED = COLLECTIONS.map(
  (c) => PRODUCTS.find((p) => p.collection === c.id && p.featured) ?? PRODUCTS.find((p) => p.collection === c.id),
).filter((p): p is NonNullable<typeof p> => Boolean(p));

function wrap(ui: React.ReactNode) {
  return render(<CartProvider>{ui}</CartProvider>);
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

describe('Phase 06 garment glimpses', () => {
  it('resolves real catalog garments by id (no invented products)', () => {
    expect(garmentById('taupe-aura-hoodie')?.name).toBe('Taupe Aura Hoodie');
    expect(garmentById('eclipse-oversized-tee')?.name).toBe('Eclipse Oversized Tee');
    expect(garmentById('does-not-exist')).toBeUndefined();
  });

  it('presents the real garment with its real price and imagery', () => {
    const hoodie = garmentById('taupe-aura-hoodie')!;
    wrap(<GarmentReveal product={hoodie} variant="emerge" rootRef={{ current: null }} />);
    expect(screen.getByText('Taupe Aura Hoodie')).toBeTruthy();
    expect(screen.getByText(/4,999/)).toBeTruthy();
    const img = screen.getByAltText(hoodie.alt);
    expect(img.getAttribute('src')).toBe(hoodie.image);
  });

  it('routes the glimpse to the real product page', () => {
    const tee = garmentById('eclipse-oversized-tee')!;
    wrap(<GarmentReveal product={tee} variant="detail" rootRef={{ current: null }} />);
    fireEvent.click(screen.getByRole('button', { name: (n) => n.includes('View Eclipse Oversized Tee') }));
    expect(window.location.hash).toBe('#/product/eclipse-oversized-tee');
  });

  it('Phase 08: the resort shirt reflects at the lake with its real price and route', () => {
    const shirt = garmentById('sandstudio-cuban-shirt')!;
    expect(shirt.name).toBe('Sandstudio Resort Shirt');
    wrap(<GarmentReveal product={shirt} variant="reflect" rootRef={{ current: null }} />);
    expect(screen.getByText('Sandstudio Resort Shirt')).toBeTruthy();
    expect(screen.getByText(/3,299/)).toBeTruthy();
    // The reflection ghost reuses the same catalog photograph.
    expect(screen.getAllByAltText(shirt.alt).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: (n) => n.includes('View Sandstudio Resort Shirt') }));
    expect(window.location.hash).toBe('#/product/sandstudio-cuban-shirt');
  });
});

describe('Phase 06 destination hero', () => {
  it('makes the first featured garment the finale hero, exactly once', () => {
    wrap(<DestinationEditorial variant="finale" />);
    const hero = FEATURED[0];
    // One View route for the hero (hero media), not duplicated in the grid.
    expect(screen.getAllByRole('button', { name: (n) => n.includes(`View ${hero.name}`) })).toHaveLength(1);
    // Supporting garments still present as cards.
    for (const p of FEATURED.slice(1)) {
      expect(screen.getByRole('button', { name: (n) => n.includes(`View ${p.name}`) })).toBeTruthy();
    }
    expect(screen.getByText(/2,499/)).toBeTruthy(); // hero price (Eclipse tee)
  });

  it('quick-adds the hero garment into the real bag', () => {
    wrap(<DestinationEditorial variant="finale" />);
    const hero = FEATURED[0];
    fireEvent.click(screen.getByRole('button', { name: (n) => n.includes(`Quick add ${hero.name}`) }));
    expect(localStorage.getItem('infinite-aura-cart-v1')).toContain(hero.id);
  });

  it('keeps the fallback grid even (no hero duplication)', () => {
    wrap(<DestinationEditorial variant="fallback" />);
    for (const p of FEATURED) {
      expect(screen.getAllByRole('button', { name: (n) => n.includes(`View ${p.name}`) })).toHaveLength(1);
    }
  });
});
