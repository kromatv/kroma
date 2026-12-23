import { describe, expect, it } from 'vitest';
import { answeredBy, renderedWith, unfilled } from './probe-words';

describe('what answered a string', () => {
  it('names the catalog, where it is written and what is wrong with it', () => {
    const probe = { scope: 'tv.kroma.torrents', locale: 'fr', grade: 'outdated' } as const;

    const line = answeredBy(probe, 'queue.tsx:12');

    expect(line).toBe(
      'tv.kroma.torrents@fr · queue.tsx:12 · source changed since it was translated',
    );
  });

  it('calls the catalog of the app itself core, and says nothing where all is well', () => {
    const line = answeredBy({ scope: null, locale: 'en', grade: 'catalog' }, undefined);

    expect(line).toBe('core@en');
  });

  it.each([
    ['fallback', 'fallback locale'],
    ['vars', 'a variable it was not given'],
    ['missing', 'no catalog answers it'],
    ['raw', 'not a key'],
    ['unreviewed', 'machine translated, not reviewed'],
  ] as const)('says what %s means where no catalog answered', (grade, said) => {
    expect(answeredBy({ scope: 'tv.kroma.vpn', locale: null, grade }, undefined)).toBe(said);
  });
});

describe('what a string was rendered with', () => {
  it('names the plural form a count picks in the locale that answered', () => {
    const lines = renderedWith({ vars: { count: 0, name: 'Ada' }, locale: 'fr' });

    expect(lines).toEqual([
      { name: 'count', line: 'count = 0 → one' },
      { name: 'name', line: 'name = Ada' },
    ]);
  });

  it('counts in English where no locale answered', () => {
    expect(renderedWith({ vars: { count: 0 }, locale: null })).toEqual([
      { name: 'count', line: 'count = 0 → other' },
    ]);
  });

  it('names no form for a count given as text, or for another number', () => {
    const lines = renderedWith({ vars: { count: '2', page: 1 }, locale: 'en' });

    expect(lines.map(({ line }) => line)).toEqual(['count = 2', 'page = 1']);
  });

  it('has no line for a string rendered with nothing', () => {
    expect(renderedWith({ vars: undefined, locale: 'en' })).toEqual([]);
  });
});

describe('what a string was not given', () => {
  it('names every placeholder left without a value', () => {
    expect(unfilled({ holes: ['name', 'count'] })).toBe('{name} {count} given no value');
  });

  it('says nothing where every one was given', () => {
    expect(unfilled({ holes: [] })).toBeNull();
  });
});
