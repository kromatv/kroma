import { describe, expect, it } from 'vitest';
import { currencyFor } from './currency';

describe('currencyFor', () => {
  it.each([
    [['fr-CH', 'fr'], 'chf'],
    [['de-LI'], 'chf'],
    [['fr', 'fr-FR'], 'eur'],
    [['en-US'], 'usd'],
    [['ja-JP'], 'usd'],
    [['fr'], 'usd'],
    [[], 'usd'],
  ])('is, for %j, %s', (languages, currency) => {
    expect(currencyFor(['usd', 'eur', 'chf'], languages)).toBe(currency);
  });

  it('is the only one there is when the reader has another', () => {
    expect(currencyFor(['chf'], ['fr-FR'])).toBe('chf');
  });
});
