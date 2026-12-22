import { afterEach, describe, expect, it, vi } from 'vitest';
import { priceIn } from './price';

const CURRENCIES = ['usd', 'eur', 'chf'];

const askingFor = (...languages: string[]) => vi.stubGlobal('navigator', { languages });

afterEach(() => vi.unstubAllGlobals());

describe('priceIn', () => {
  it('leaves the decimals out of a whole amount', () => {
    askingFor('en-US');

    expect(priceIn('en', { amount: 2900, currencies: CURRENCIES })).toBe('$29');
  });

  it('keeps both decimals of any other', () => {
    askingFor('en-US');

    expect(priceIn('en', { amount: 2950, currencies: CURRENCIES })).toBe('$29.50');
  });

  it('writes the amount the way the reader does, in their own currency', () => {
    askingFor('fr-FR');

    expect(priceIn('fr', { amount: 2900, currencies: CURRENCIES })).toBe('29\u00a0€');
  });
});
