import { env } from './env';

/** Format an amount in minor units (paise/cents) as a localized price. */
export function formatPrice(minorUnits: number): string {
  const major = minorUnits / 100;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: env.currency,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${env.currency} ${major.toLocaleString('en-IN')}`;
  }
}

/** Format an ISO date for display. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
