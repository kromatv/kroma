import { describe, expect, it } from 'vitest';
import { priceIn } from './price';

describe('priceIn', () => {
  it('leaves the decimals out of a whole amount', () => {
    expect(priceIn('en', { amount: 2900, currency: 'EUR' })).toBe('€29');
  });

  it('keeps both decimals of any other', () => {
    expect(priceIn('en', { amount: 2950, currency: 'EUR' })).toBe('€29.50');
  });

  it('writes the amount the way the reader does', () => {
    expect(priceIn('fr', { amount: 2900, currency: 'EUR' })).toBe('29\u00a0€');
  });
});
