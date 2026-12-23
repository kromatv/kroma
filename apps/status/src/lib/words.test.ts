import { describe, expect, it } from 'vitest';
import { languages, wordsIn } from '#status/lib/words';

describe('wordsIn', () => {
  it('says the same things in every language, and none of them in English twice', () => {
    const titles = languages.LOCALES.map(({ code }) => wordsIn(code).well_title);

    expect(titles).toHaveLength(10);
    expect(new Set(titles).size).toBe(10);
  });
});
