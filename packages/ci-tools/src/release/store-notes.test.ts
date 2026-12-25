import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { locales } from '../app-store/listing';
import { root } from '../root';
import { TempRoot } from '../temp-root.fixture';
import { storeNotes } from './store-notes';

const repo = new TempRoot();

afterEach(() => {
  repo.empty();
});

describe('storeNotes', () => {
  it('reads one screen in every language', () => {
    repo.write({
      'releases/1.2.3/store/fr-FR/phone.txt': 'Nouveautés\n',
      'releases/1.2.3/store/en-US/phone.txt': 'News\n',
      'releases/1.2.3/store/en-US/tv.txt': 'On the television',
    });

    expect(storeNotes(repo.path, '1.2.3', 'phone')).toEqual([
      { locale: 'en-US', text: 'News' },
      { locale: 'fr-FR', text: 'Nouveautés' },
    ]);
  });

  it('refuses a release with no text for the stores', () => {
    expect(() => storeNotes(repo.path, '1.2.3', 'tv')).toThrow(
      'releases/1.2.3/store holds no text for the public stores',
    );
  });

  it('refuses a language that says nothing for the screen', () => {
    repo.write({ 'releases/1.2.3/store/en-US/phone.txt': 'News' });

    expect(() => storeNotes(repo.path, '1.2.3', 'tv')).toThrow(
      /en-US\/tv\.txt has 0 characters, the stores take 1 to 500/,
    );
  });

  it('takes 500 characters and refuses one more', () => {
    repo.write({
      'releases/1.2.3/store/en-US/phone.txt': 'a'.repeat(500),
      'releases/1.2.3/store/en-US/tv.txt': 'a'.repeat(501),
    });

    expect(storeNotes(repo.path, '1.2.3', 'phone')[0]?.text).toHaveLength(500);
    expect(() => storeNotes(repo.path, '1.2.3', 'tv')).toThrow(/tv\.txt has 501 characters/);
  });
});

describe('the store texts of this repository', () => {
  const written = readdirSync(join(root, 'releases')).filter((version) =>
    existsSync(join(root, 'releases', version, 'store')),
  );

  it('fit both stores, in every language of the listing', () => {
    for (const version of written) {
      for (const screen of ['phone', 'tv'] as const) {
        expect(storeNotes(root, version, screen).map((n) => n.locale)).toEqual(locales(root));
      }
    }
  });
});
