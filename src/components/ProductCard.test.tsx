import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProductCard from './ProductCard';
import { PRODUCTS } from '../data/products';

describe('ProductCard', () => {
  it('renders the product name, price and category', () => {
    const product = PRODUCTS[0];
    render(
      <MemoryRouter>
        <ProductCard product={product} />
      </MemoryRouter>,
    );
    expect(screen.getByText(product.name)).toBeInTheDocument();
    expect(screen.getByText('₹4,999')).toBeInTheDocument();
    expect(screen.getByText(product.category)).toBeInTheDocument();
  });

  it('links to the product page', () => {
    const product = PRODUCTS[1];
    render(
      <MemoryRouter>
        <ProductCard product={product} />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: new RegExp(product.name) });
    expect(link).toHaveAttribute('href', `/product/${product.slug}`);
  });

  it('shows a Limited badge for limited products', () => {
    const product = PRODUCTS[0];
    expect(product.limited).toBe(true);
    render(
      <MemoryRouter>
        <ProductCard product={product} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Limited')).toBeInTheDocument();
  });
});
