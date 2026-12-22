import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogs, previousNotes, readSource } from './release-sources';

const repo = await vi.hoisted(async () => {
  const { TempRoot } = await import('../temp-root.fixture');
  return new TempRoot();
});

vi.mock('../root', () => ({ root: repo.path }));

afterEach(() => repo.empty());

describe('what the writer reads', () => {
  it('takes every catalog of a language, folders included, in a stable order', () => {
    repo.write({
      'packages/core/src/locales/fr/nav.json': '{"n":1}',
      'packages/core/src/locales/fr/admin/users.json': '{"u":1}',
      'packages/core/src/locales/fr/README.md': 'no',
      'packages/core/src/locales/en/nav.json': '{}',
    });

    expect(catalogs('fr')).toEqual([
      { lang: 'fr', file: 'admin/users.json', text: '{"u":1}' },
      { lang: 'fr', file: 'nav.json', text: '{"n":1}' },
    ]);
  });

  it('takes the newest notes a person wrote, in both languages', () => {
    repo.write({
      'releases/0.9.0/en.md': 'nine',
      'releases/0.9.0/fr.md': 'neuf',
      'releases/0.10.0/en.md': 'ten',
      'releases/0.10.0/fr.md': 'dix',
      'releases/0.11.0/en.md': 'draft',
      'releases/0.11.0/release.json': '{"draft":true}',
    });

    expect(previousNotes()).toEqual([
      { lang: 'en', text: 'ten' },
      { lang: 'fr', text: 'dix' },
    ]);
  });

  it('has no earlier notes before the first release', () => {
    expect(previousNotes()).toEqual([]);
  });

  it('reads any file of the repository as text', () => {
    repo.write({ 'docs/release-notes.md': 'guide' });

    expect(readSource('docs/release-notes.md')).toBe('guide');
  });
});
