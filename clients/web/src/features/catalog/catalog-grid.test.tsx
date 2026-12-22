// @vitest-environment jsdom

import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogGrid, MovieGrid, ShowGrid } from '#web/features/catalog/catalog-grid.component';
import {
  filmCard,
  serveCatalog,
  showCard,
  showInCatalog,
} from '#web/features/catalog/catalog-stage.fixture';

class QuietResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeEach(() => {
  serveCatalog();
  vi.stubGlobal('ResizeObserver', QuietResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1046);
});

const pages = () => screen.getAllByRole('link').map((tile) => tile.getAttribute('href'));

const band = () => [{ key: 'band', row: 1, node: <p>band</p> }];

describe('the catalogue’s grids', () => {
  it('lay out films, with what is laid across them', async () => {
    await showInCatalog(
      <MovieGrid movies={[filmCard('Alien'), filmCard('Dune')]} inserts={band} />,
    );

    expect(pages()).toEqual(['/movies/Alien', '/movies/Dune']);
    expect(screen.getByText('band')).toBeTruthy();
  });

  it('lay out shows, with what is laid across them', async () => {
    await showInCatalog(<ShowGrid shows={[showCard('Dark')]} inserts={band} />);

    expect(pages()).toEqual(['/shows/Dark']);
    expect(screen.getByText('band')).toBeTruthy();
  });

  it('mix films and shows in the order given', async () => {
    await showInCatalog(
      <CatalogGrid
        entries={[
          { kind: 'show', show: showCard('Dark') },
          { kind: 'movie', movie: filmCard('Alien') },
        ]}
      />,
    );

    expect(pages()).toEqual(['/shows/Dark', '/movies/Alien']);
  });
});
