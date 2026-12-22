// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Catalog } from '#site/lib/catalog';
import { toSiteCatalog } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';
import { CatalogList } from './catalog-list.component';

const catalog = (modules: unknown[], generatedAt: string | null = null) =>
  toSiteCatalog(Catalog.parse({ generatedAt, modules }));

afterEach(cleanup);

describe('CatalogList', () => {
  it('lists each module with what it needs, and leaves the libraries out', () => {
    const { container } = render(
      <CatalogList
        catalog={catalog(
          [
            {
              id: 'tv.kroma.torrents',
              name: 'Downloads',
              description: 'Fetches a file.',
              icon: 'data:image/svg+xml;base64,AAA',
              dependencies: { 'tv.kroma.scene': '*' },
            },
            { id: 'tv.kroma.scene', name: 'Release parser', library: true },
            { id: 'tv.kroma.vpn', name: 'VPN' },
          ],
          '2026-12-22T09:00:00Z',
        )}
      />,
    );

    expect(screen.getAllByRole('heading').map(({ textContent }) => textContent)).toEqual([
      'VPN',
      'Downloads',
    ]);
    expect(screen.getByText('Fetches a file.')).toBeDefined();
    expect(screen.getByText(m.modules_catalog_needs({ names: 'Release parser' }))).toBeDefined();
    expect(screen.getByText(m.modules_catalog_updated({ day: '2026-12-22' }))).toBeDefined();
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });

  it('says so when the catalog could not be read', () => {
    render(<CatalogList catalog={catalog([])} />);

    expect(screen.getByText(m.modules_catalog_empty())).toBeDefined();
  });
});
