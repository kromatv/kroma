import { describe, expect, it } from 'vitest';
import { languageHint, listedHint } from './language-hint';
import { french, localeOf } from './views.fixture';

const DONE = { missing: 0, translated: 4, outdated: 0, unreviewed: 0 };

describe('languageHint', () => {
  it('says what is left to do in the language', () => {
    expect(languageHint(french, { ...DONE, missing: 2, outdated: 1 })).toBe(
      'français · fr · 2 missing · 1 outdated',
    );
  });

  it('says so when nothing is', () => {
    expect(languageHint(french, DONE)).toBe('français · fr · All translated');
  });
});

describe('listedHint', () => {
  it('counts no work in the source, which every language translates', () => {
    expect(listedHint(localeOf({ isSource: true }))).toBe(
      'français · fr · The text every language translates',
    );
  });

  it('says what is left in any other language', () => {
    expect(listedHint(localeOf())).toBe('français · fr · 3 missing');
  });
});
