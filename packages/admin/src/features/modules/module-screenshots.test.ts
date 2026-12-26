import { describe, expect, it } from 'vitest';
import { screenshotsOf } from './module-screenshots';

const screenshots = { en: ['/lights'], fr: ['/lumieres'], 'pt-BR': ['/luzes'] };

describe('screenshotsOf', () => {
  it.each([
    ['fr', '/lumieres'],
    ['fr-CH', '/lumieres'],
    ['pt-BR', '/luzes'],
    ['de', '/lights'],
  ])('shows a reader in %s the pictures of %s', (locale, picture) => {
    expect(screenshotsOf({ screenshots }, locale)).toEqual([picture]);
  });

  it('is empty for a module with no picture, and for one no catalog lists', () => {
    expect(screenshotsOf({ screenshots: null }, 'fr')).toEqual([]);
    expect(screenshotsOf({ screenshots: {} }, 'fr')).toEqual([]);
    expect(screenshotsOf(undefined, 'fr')).toEqual([]);
  });
});
