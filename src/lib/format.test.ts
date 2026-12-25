import { describe, it, expect } from 'vitest';
import { formatPrice, formatDate } from './format';

describe('formatPrice', () => {
  it('formats minor units as INR with no decimals', () => {
    expect(formatPrice(499900)).toBe('₹4,999');
    expect(formatPrice(1299900)).toBe('₹12,999');
  });

  it('formats zero', () => {
    expect(formatPrice(0)).toBe('₹0');
  });
});

describe('formatDate', () => {
  it('formats ISO dates', () => {
    expect(formatDate('2026-12-25T10:00:00Z')).toContain('2026');
  });

  it('returns the input for invalid dates', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });
});
