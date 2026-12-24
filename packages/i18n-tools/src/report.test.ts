import { describe, expect, it } from 'vitest';
import { asJson, detail, overview, overviewMarkdown, percent } from './report.ts';
import { emptyTally, type LanguageStatus, type LocaleStatus, type Tally } from './status.ts';

const NAMES: Record<string, string> = { fr: 'Français', de: 'Deutsch' };
const names = (locale: string) => NAMES[locale] ?? '';

const tally = (counts: Partial<Tally>): Tally => ({ ...emptyTally(), ...counts });

const DONE = tally({ total: 4, translated: 4 });
const PART = tally({ total: 4, translated: 2, unreviewed: 1, outdated: 1, missing: 1 });

function set(overrides: Partial<LocaleStatus>): LocaleStatus {
  return {
    set: 'core',
    locale: 'de',
    stage: 'beta',
    tally: PART,
    files: new Map([['nav', PART]]),
    missing: [],
    outdated: [],
    unreviewed: [],
    strays: [],
    messages: new Map(),
    lock: new Map(),
    nextLock: new Map(),
    ...overrides,
  };
}

const french: LanguageStatus = {
  locale: 'fr',
  stage: 'stable',
  source: true,
  tally: DONE,
  sets: [],
};

const german = (sets: LocaleStatus[] = []): LanguageStatus => ({
  locale: 'de',
  stage: 'beta',
  source: false,
  tally: PART,
  sets,
});

describe('how far a language has come', () => {
  it.each([
    [{ total: 0 }, '100%'],
    [{ total: 4, translated: 4 }, '100%'],
    [{ total: 4, translated: 2, inherited: 1, missing: 1 }, '75.0%'],
    [{ total: 100_000, translated: 99_999, missing: 1 }, '99.9%'],
    [{ total: 2, missing: 2 }, '0.0%'],
  ])('of %j is %s', (counts, said) => {
    expect(percent(tally(counts))).toBe(said);
  });
});

describe('the overview of every language', () => {
  it('lines the languages up, with a bar of what is done', () => {
    expect(overview([french, german()], names).split('\n')).toEqual([
      'Language      Stage   Translated  Unreviewed  Inherited  Outdated  Missing  Coverage',
      'fr  Français  source           4           0          0         0        0      100%  ████████████████',
      'de  Deutsch   beta             2           1          0         1        1     75.0%  ████████████░░░░',
    ]);
  });

  it('is a table in Markdown, without the bar', () => {
    const unnamed = { ...german(), locale: 'nl' };

    expect(overviewMarkdown([french, unnamed], names).split('\n')).toEqual([
      '| Language | Stage | Translated | Unreviewed | Inherited | Outdated | Missing | Coverage |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
      '| `fr` Français | source | 4 | 0 | 0 | 0 | 0 | 100% |',
      '| `nl` | beta | 2 | 1 | 0 | 1 | 1 | 75.0% |',
    ]);
  });

  it('is as short as its heading when there is no language', () => {
    expect(overview([], names)).toMatch(/^Language {2}Stage .* Coverage$/);
  });
});

describe('one language in full', () => {
  it('says so when nothing is left', () => {
    const files = new Map([['nav', DONE]]);

    expect(detail({ ...french, sets: [set({ files })] }, names, 10)).toBe(
      'fr  Français: source, 100% of 4 messages (0 outdated, 0 missing, 0 unreviewed)\nNothing left to translate.',
    );
  });

  it('lists each file with work left, then the keys, and how many it cut', () => {
    const files = new Map([
      ['nav', PART],
      ['cart', DONE],
    ]);
    const app = set({ files, missing: ['nav.home', 'nav.back', 'nav.more'], outdated: ['nav.up'] });
    const site = set({
      set: 'www',
      files: new Map([['', tally({ total: 1, translated: 1, unreviewed: 1 })]]),
      unreviewed: ['site.title'],
    });

    expect(detail(german([app, site]), names, 2).split('\n')).toEqual([
      'de  Deutsch: beta, 75.0% of 4 messages (1 outdated, 1 missing, 1 unreviewed)',
      '',
      'File       Messages  Translated  Unreviewed  Inherited  Outdated  Missing  Coverage',
      'core  nav         4           2           1          0         1        1     75.0%',
      'www               1           1           1          0         0        0      100%',
      '',
      'Outdated (1)',
      '  nav.up',
      '',
      'Missing (3)',
      '  nav.home',
      '  nav.back',
      '  and 1 more',
      '',
      'Unreviewed (1)',
      '  site.title',
    ]);
  });
});

describe('the report as data', () => {
  it('gives every language, set and file its counts and its share', () => {
    const report = asJson([german([set({ missing: ['nav.home'] })])]);

    const counts = { ...PART, coverage: 0.75 };
    expect(report).toEqual({
      languages: [
        {
          locale: 'de',
          stage: 'beta',
          ...counts,
          sets: [
            {
              set: 'core',
              ...counts,
              files: { nav: counts },
              outdated: [],
              missing: ['nav.home'],
              unreviewed: [],
            },
          ],
        },
      ],
    });
  });
});
