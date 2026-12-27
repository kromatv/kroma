import type { ArtOffer } from '@kromatv/client/media';
import { createTranslator } from '@kromatv/core';
import { expect, it } from 'vitest';
import { offerLanguages } from './offer-languages';

const en = createTranslator('en');

const inLanguage = (language: string | null): ArtOffer => ({
  file: 'p.jpg',
  previewUrl: '/api/images/p.jpg',
  language,
  width: 1000,
  height: 1500,
  current: false,
});

it('names a language it does not know by its code', () => {
  const [language] = offerLanguages(en, [inLanguage('xx')]);

  expect(language?.label).toBe('XX');
});

it('lists the languages of the pictures, the most common first, with how many have each', () => {
  const offers = ['fr', null, 'en', 'en', null, 'en'].map(inLanguage);

  const languages = offerLanguages(en, offers);

  expect(languages.map(({ value, note }) => [value, note])).toEqual([
    ['en', '3'],
    ['-', '2'],
    ['fr', '1'],
  ]);
});
