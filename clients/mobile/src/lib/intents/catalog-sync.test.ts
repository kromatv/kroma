import { describe, expect, it, vi } from 'vitest';
import {
  type ArtworkUrl,
  type CatalogSystem,
  catalogKeeper,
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

function system() {
  const calls: string[] = [];
  const handle: CatalogSystem = {
    publish: vi.fn(async () => void calls.push('publish')),
    keepPosters: vi.fn(async () => void calls.push('keep')),
    showTitles: vi.fn(async () => void calls.push('show')),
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
  it('publishes the titles and keeps their posters before Spotlight shows them', async () => {
    const { handle, calls } = system();

    await syncCatalog(EMPTY_CATALOG, handle);

    expect(calls).toEqual(['publish', 'keep', 'show']);
    expect(handle.publish).toHaveBeenCalledWith('title', []);
  });
});

describe('serially', () => {
  it('starts a task once the one before it has settled, failed or not', async () => {
    const run = serially();
    const order: string[] = [];
    const gate: { open?: () => void } = {};
    const held = new Promise<void>((resolve) => {
      gate.open = resolve;
    });

    run(async () => {
      await held;
      order.push('first');
      throw new Error('refused');
    });
    run(async () => void order.push('second'));
    gate.open?.();

    await vi.waitFor(() => expect(order).toEqual(['first', 'second']));
  });
});

describe('catalogKeeper', () => {
  const library = { entities: [{ id: 'movie:m1', title: 'Heat' }], posters: {} };

  it('hands each catalog to the system in the order it came', async () => {
    const { handle } = system();
    const keeper = catalogKeeper(handle);

    keeper.sync(library);
    keeper.sync(EMPTY_CATALOG);

    await vi.waitFor(() => expect(handle.publish).toHaveBeenCalledTimes(2));
    expect(vi.mocked(handle.publish).mock.calls.map(([, entities]) => entities.length)).toEqual([
      1, 0,
    ]);
  });

  it('empties the catalog once the last screen holding it is gone', async () => {
    const { handle } = system();
    const keeper = catalogKeeper(handle);
    const release = keeper.hold();

    release();

    await vi.waitFor(() => expect(handle.publish).toHaveBeenCalledWith('title', []));
    expect(handle.showTitles).toHaveBeenCalledOnce();
  });

  it('keeps the catalog while a screen is drawn again', async () => {
    const { handle } = system();
    const keeper = catalogKeeper(handle);
    const first = keeper.hold();

    first();
    keeper.hold();
    keeper.sync(library);

    await vi.waitFor(() => expect(handle.publish).toHaveBeenCalledOnce());
    expect(handle.publish).toHaveBeenCalledWith('title', library.entities);
  });
});
