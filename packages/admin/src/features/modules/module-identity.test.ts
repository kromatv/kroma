import type { MessageKey } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { sourceName, wordsOf } from '#admin/features/modules/module-identity';
import { catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';

const ID = 'tv.kroma.remote';
const key = (message: MessageKey): string => message;

const held = heldModule(ID, { name: 'Remote access', description: 'Held on this server' });
const listed = catalogRow(ID, {
  name: 'Remote access (catalog)',
  description: 'Listed in the catalog',
  tagline: 'Watch away from home.',
  translations: { fr: { name: 'Accès distant', tagline: 'Regardez loin de chez vous.' } },
});

describe('wordsOf', () => {
  it('names a module by what the server holds over what the catalog says', () => {
    const words = wordsOf({ id: ID, installed: held, entry: listed }, 'en');

    expect(words).toMatchObject({ name: 'Remote access', description: 'Held on this server' });
  });

  it('reads a module the server does not hold from the catalog', () => {
    const words = wordsOf({ id: ID, installed: undefined, entry: listed }, 'fr');

    expect(words).toEqual({
      name: 'Accès distant',
      description: 'Listed in the catalog',
      tagline: 'Regardez loin de chez vous.',
    });
  });

  it('takes from the catalog a word the installed manifest leaves out', () => {
    const installed = { ...held, description: null };

    const words = wordsOf({ id: ID, installed, entry: listed }, 'en');

    expect(words.description).toBe('Listed in the catalog');
    expect(words.tagline).toBe('Watch away from home.');
  });

  it('names a module neither knows by its id, with no description', () => {
    const words = wordsOf({ id: 'tv.kroma.gone', installed: undefined, entry: undefined }, 'en');

    expect(words).toMatchObject({ name: 'tv.kroma.gone', description: '' });
  });
});

describe('sourceName', () => {
  it("names the official registry in the reader's words, and any other by its own", () => {
    expect(sourceName(key, 'Official')).toBe('admin.modulesOfficial');
    expect(sourceName(key, 'Friends')).toBe('Friends');
  });
});
