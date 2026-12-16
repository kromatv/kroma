import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import type { TitleGenres } from './genre';
import { titleFacts } from './title-facts';

const t = createTranslator('en');

const genres = (...names: string[]): TitleGenres => ({ genres: names });

describe('the line under a title name', () => {
  it('reads the year, the length it was given and two genres at most', () => {
    const title = { year: 1995, metadata: genres('Action', 'Thriller', 'Crime') };

    expect(titleFacts(t, title, '2h50')).toBe('1995 · 2h50 · Action · Thriller');
  });

  it('carries a show season count where a film carries its runtime', () => {
    const title = { year: 2022, metadata: genres('Drama') };

    expect(titleFacts(t, title, '2 seasons')).toBe('2022 · 2 seasons · Drama');
  });

  it('leaves out each part it does not know', () => {
    expect(titleFacts(t, { year: null, metadata: genres('Drama') }, null)).toBe('Drama');
    expect(titleFacts(t, { year: 2001, metadata: null }, '')).toBe('2001');
  });

  it('is empty for a title known by none of them', () => {
    expect(titleFacts(t, {}, null)).toBe('');
  });
});
