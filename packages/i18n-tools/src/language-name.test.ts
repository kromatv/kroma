import { describe, expect, it } from 'vitest';
import { languageName } from './language-name.ts';

describe('languageName', () => {
  it('names a language in another, as a heading', () => {
    expect(languageName('de', 'fr')).toBe('Allemand');
  });

  it('has no name for a language Intl does not know, or in a tag that is not one', () => {
    expect([languageName('qq', 'en'), languageName('de', 'not a tag')]).toEqual([null, null]);
  });
});
