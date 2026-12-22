import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CatalogIndex } from './catalog-index.ts';
import { catalogFolder, saveCatalog } from './catalogs.fixture.ts';

function indexed(): CatalogIndex {
  const index = new CatalogIndex(
    catalogFolder({
      'i18n.json': { source: 'fr' },
      'fr/nav.json': { 'nav.home': 'Accueil' },
      'en/nav.json': { 'nav.home': 'Home' },
    }),
  );
  index.rescan();
  return index;
}

const reads = (id: string) => new CatalogIndex('/app/locales').isReader(id);

describe('a saved catalog', () => {
  it('changes the known messages when it is of the source language', () => {
    const index = indexed();
    saveCatalog(index.root, 'fr/nav.json', { 'nav.back': 'Retour' });

    index.reread({ locale: 'fr', namespace: 'nav', file: 'nav' });

    expect(index.keys.get('nav')).toEqual(['nav.back']);
  });

  it('changes nothing in any other language', () => {
    const index = indexed();
    saveCatalog(index.root, 'en/nav.json', { 'nav.back': 'Back' });

    index.reread({ locale: 'en', namespace: 'nav', file: 'nav' });

    expect(index.keys.get('nav')).toEqual(['nav.home']);
  });
});

describe('a file on disk', () => {
  it('is a catalog when it sits under a locale of the folder', () => {
    const index = new CatalogIndex('/app/locales');

    expect(index.catalogAt('/app/locales/fr/admin/users.json')).toEqual({
      locale: 'fr',
      namespace: 'admin',
      file: 'admin/users',
    });
    expect(index.catalogAt('/app/locales/i18n.json')).toBeNull();
    expect(index.catalogAt('/app/locales/fr/notes.md')).toBeNull();
    expect(index.catalogAt('/app/locales-old/fr/nav.json')).toBeNull();
  });

  it('is the project file only at the top of the folder', () => {
    const index = new CatalogIndex('/app/locales');

    expect(index.isProject('/app/locales/i18n.json')).toBe(true);
    expect(index.isProject('/app/locales/fr/i18n.json')).toBe(false);
  });
});

describe('a module that can name a message', () => {
  it.each(['/app/src/page.tsx', '/app/src/page.tsx?v=1', '/app/src/page.mjs', '/app/src/a.cts'])(
    'is source of the app: %s',
    (id) => {
      expect(reads(id)).toBe(true);
    },
  );

  it.each([
    ['the bundler', '\0virtual.ts'],
    ['a declaration', '/app/src/page.d.ts'],
    ['a stylesheet', '/app/src/page.css'],
    ['a stylesheet asked for by a script', '/app/src/page.css?from=page.ts'],
    ['a dependency', '/app/node_modules/pkg/index.js'],
    ['the catalogs', '/app/locales/index.ts'],
    ['the engine', fileURLToPath(new URL('../src/define.ts', import.meta.url))],
  ])('is not one of %s', (_owner, id) => {
    expect(reads(id)).toBe(false);
  });
});
