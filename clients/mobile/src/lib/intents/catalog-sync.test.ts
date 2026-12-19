import { describe, expect, it, vi } from 'vitest';
import {
  type ArtworkUrl,
  type CatalogSystem,
  EMPTY_CATALOG,
  serially,
  syncCatalog,
  systemCatalog,
} from './catalog-sync';
import { type ListedTitle, posterFile } from './title-catalog';

const kinds = { movie: 'Film', show: 'Série' };
const artwork: ArtworkUrl = (url, width) => (url ? `https://kroma.test${url}?w=${width}` : null);

const listed = (id: string, posterUrl: string | null): ListedTitle => ({
  id,
  title: id,
  year: null,
  metadata: { title: id, posterUrl },
});

function system(added: number) {
  const calls: string[] = [];
  const handle: CatalogSystem = {
    publish: vi.fn(async () => void calls.push('publish')),
    keepPosters: vi.fn(async () => {
      calls.push('keep');
      return added;
    }),
    reindex: vi.fn(async () => void calls.push('reindex')),
  };
  return { handle, calls };
}

describe('systemCatalog', () => {
  it('waits until both lists have arrived', () => {
    expect(systemCatalog(undefined, [], { kinds, artwork })).toBeNull();
    expect(systemCatalog([], undefined, { kinds, artwork })).toBeNull();
  });

  it('downloads the poster of every title that has artwork of its own', () => {
    const movie = listed('m1', '/api/images/a.webp');
    const show = listed('s1', '/api/images/b.webp');
    const movieFile = posterFile('movie', movie) ?? '';
    const showFile = posterFile('show', show) ?? '';

    const catalog = systemCatalog([movie, listed('m2', null)], [show], { kinds, artwork });

    expect(catalog?.posters).toEqual({
      [movieFile]: 'https://kroma.test/api/images/a.webp?w=120',
      [showFile]: 'https://kroma.test/api/images/b.webp?w=120',
    });
    expect(catalog?.entities.map(({ metadata }) => metadata?.poster)).toEqual([
      movieFile,
      undefined,
      showFile,
    ]);
  });

  it('keeps no poster the server cannot hand over', () => {
    const catalog = systemCatalog([listed('m1', '/api/images/a.webp')], [], {
      kinds,
      artwork: () => null,
    });

    expect(catalog?.posters).toEqual({});
  });
});

describe('syncCatalog', () => {
  it('publishes the titles before it keeps their posters', async () => {
    const { handle, calls } = system(0);

    await syncCatalog(EMPTY_CATALOG, handle);

    expect(calls).toEqual(['publish', 'keep']);
    expect(handle.publish).toHaveBeenCalledWith('title', []);
  });

  it('has Spotlight index the titles again once a poster arrived', async () => {
    const { handle, calls } = system(3);

    await syncCatalog(EMPTY_CATALOG, handle);

    expect(calls).toEqual(['publish', 'keep', 'reindex']);
    expect(handle.reindex).toHaveBeenCalledWith('title');
  });
});

describe('serially', () => {
  it('starts a task once the one before it has settled, failed or not', async () => {
    const run = serially();
    const order: string[] = [];
    const held = Promise.withResolvers<void>();

    run(async () => {
      await held.promise;
      order.push('first');
      throw new Error('refused');
    });
    run(async () => void order.push('second'));
    held.resolve();

    await vi.waitFor(() => expect(order).toEqual(['first', 'second']));
  });
});
