/** Checkout form validation — pure functions, unit-tested. */

export interface CheckoutForm {
  email: string;
  fullName: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string;
}

export type CheckoutErrors = Partial<Record<keyof CheckoutForm, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+\d][\d\s()-]{7,17}$/;
const POSTAL_RE = /^[A-Za-z0-9][A-Za-z0-9\s-]{2,9}$/;

export function validateCheckout(form: CheckoutForm): CheckoutErrors {
  const errors: CheckoutErrors = {};

  if (!EMAIL_RE.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (form.fullName.trim().length < 3) {
    errors.fullName = 'Enter your full name.';
  }
  if (form.address.trim().length < 8) {
    errors.address = 'Enter a complete street address.';
  }
  if (form.city.trim().length < 2) {
    errors.city = 'Enter your city.';
  }
  if (form.state.trim().length < 2) {
    errors.state = 'Enter your state / region.';
  }
  if (!POSTAL_RE.test(form.postalCode.trim())) {
    errors.postalCode = 'Enter a valid postal code.';
  }
  if (!PHONE_RE.test(form.phone.trim())) {
    errors.phone = 'Enter a valid phone number.';
  }
  return errors;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}
