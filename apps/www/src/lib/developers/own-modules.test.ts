// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { Catalog } from '#site/lib/catalog';
import { toSiteCatalog } from '#site/lib/modules';
import { ownModules } from './own-modules';

describe('ownModules', () => {
  it('shows only the modules of the catalog, each with its source', () => {
    const { modules } = toSiteCatalog(
      Catalog.parse({
        generatedAt: null,
        modules: [
          { id: 'tv.kroma.vpn', name: 'VPN' },
          { id: 'tv.kroma.trailers', name: 'Trailers' },
          { id: 'tv.kroma.lights', name: 'Lights' },
        ],
      }),
    );

    const shown = ownModules(modules);

    expect(shown.map(({ mod }) => mod.name)).toEqual(['Lights', 'Trailers']);
    expect(shown[0]?.source).toBe(
      'https://github.com/kromatv/modules/tree/main/modules/tv.kroma.lights',
    );
  });
});
