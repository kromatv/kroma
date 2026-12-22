import { describe, expect, it } from 'vitest';
import { renderCatalogModule, specifier } from './catalog-module.ts';

const FILES = [
  { locale: 'fr', namespace: 'nav', file: 'nav' },
  { locale: 'en', namespace: 'nav', file: 'nav' },
  { locale: 'fr', namespace: 'admin', file: 'admin' },
];

const NAV = { root: '/app/locales', file: 'nav', files: FILES, complete: ['fr'] };

const lines = (how: { eager: boolean }) =>
  renderCatalogModule({ ...NAV, ...how })
    .trimEnd()
    .split('\n')
    .slice(1);

describe('a path written into generated source', () => {
  it('is quoted as it is', () => {
    expect(specifier('/app/locales/fr/nav.json')).toBe('"/app/locales/fr/nav.json"');
  });

  it.each(['/app/it"s/nav.json', "/app/it's/nav.json", '/app/a\nb.json', '/app/a\\b.json'])(
    'is refused when it could close the quote: %j',
    (path) => {
      expect(() => specifier(path)).toThrow(`catalog path cannot be imported: ${path}`);
    },
  );
});

describe('the module of a catalog file', () => {
  it('fetches each locale on its own, and listens for a saved one', () => {
    expect(lines({ eager: false })).toEqual([
      'announceCatalogs("nav", { "fr": () => import("/app/locales/fr/nav.json").then((m) => m.default), "en": () => import("/app/locales/en/nav.json").then((m) => m.default) }, ["fr"]);',
      'if (import.meta.hot) {',
      '  import.meta.hot.on("kroma:catalog", (saved) => {',
      '    if (saved.file === "nav") announceCatalogs("nav", { [saved.locale]: saved.catalog });',
      '  });',
      '}',
    ]);
  });

  it('carries every locale with it when eager', () => {
    expect(lines({ eager: true })).toEqual([
      'import catalog0 from "/app/locales/fr/nav.json";',
      'import catalog1 from "/app/locales/en/nav.json";',
      'announceCatalogs("nav", { "fr": catalog0, "en": catalog1 }, ["fr"]);',
    ]);
  });
});
