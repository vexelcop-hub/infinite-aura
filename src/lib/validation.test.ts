import { describe, it, expect } from 'vitest';
import { validateCheckout, isValidEmail, type CheckoutForm } from './validation';

const VALID: CheckoutForm = {
  email: 'you@aura.world',
  fullName: 'Aria Nair',
  address: '14 Obsidian Lane, Kowdiar',
  city: 'Thiruvananthapuram',
  state: 'Kerala',
  postalCode: '695003',
  phone: '+91 98765 43210',
};

describe('validateCheckout', () => {
  it('accepts a complete valid form', () => {
    expect(validateCheckout(VALID)).toEqual({});
  });

  it('rejects an invalid email', () => {
    expect(validateCheckout({ ...VALID, email: 'not-an-email' }).email).toBeDefined();
    expect(validateCheckout({ ...VALID, email: '' }).email).toBeDefined();
  });

  it('rejects a short name', () => {
    expect(validateCheckout({ ...VALID, fullName: 'Al' }).fullName).toBeDefined();
  });

  it('rejects a short address', () => {
    expect(validateCheckout({ ...VALID, address: 'Flat 1' }).address).toBeDefined();
  });

  it('rejects an invalid phone', () => {
    expect(validateCheckout({ ...VALID, phone: 'abc' }).phone).toBeDefined();
  });

  it('rejects an invalid postal code', () => {
    expect(validateCheckout({ ...VALID, postalCode: '!!' }).postalCode).toBeDefined();
  });

  it('flags every missing field on an empty form', () => {
    const errors = validateCheckout({
      email: '',
      fullName: '',
      address: '',
      city: '',
      state: '',
      postalCode: '',
      phone: '',
    });
    expect(Object.keys(errors)).toHaveLength(7);
  });
});

describe('isValidEmail', () => {
  it('accepts standard addresses', () => {
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('  user@example.com  ')).toBe(true);
  });

  it('rejects malformed addresses', () => {
    expect(isValidEmail('plainaddress')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });
});
