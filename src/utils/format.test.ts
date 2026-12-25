import { describe, expect, it } from 'vitest';
import { inr } from './format';

describe('inr currency formatting (en-IN, no decimals)', () => {
  it('formats zero and small amounts', () => {
    expect(inr(0)).toBe('₹0');
    expect(inr(149)).toBe('₹149');
    expect(inr(899)).toBe('₹899');
  });

  it('groups thousands the Indian way', () => {
    expect(inr(2499)).toBe('₹2,499');
    expect(inr(4999)).toBe('₹4,999');
    expect(inr(5499)).toBe('₹5,499');
  });

  it('uses lakh grouping for large amounts', () => {
    expect(inr(123456)).toBe('₹1,23,456');
    expect(inr(10000000)).toBe('₹1,00,00,000');
  });

  it('never shows decimal places', () => {
    expect(inr(2499.7)).not.toContain('.');
  });
});
