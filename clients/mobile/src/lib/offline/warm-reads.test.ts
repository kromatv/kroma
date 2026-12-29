import { ShowId } from '@kromatv/client/media';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { HOME_LAYOUTS } from '#mobile/lib/home-sections';
import { catalogueClient, episode, filmCard, seriesCard } from './catalogue.fixture';
import { detailTargets, warmReads } from './warm-reads';

const LISTS = {
  '/movies?view=card': [filmCard('m1', 'Dune'), filmCard('m2', 'Heat')],
  '/shows?view=card': [seriesCard('s1', 'The Office'), seriesCard('s2', 'Dark')],
  '/my-list': ['m1', 's1'],
  '/continue': [
    { positionMs: 60_000, durationMs: 2_400_000, updatedAt: '', item: episode('s2', 1, 3) },
  ],
};

function warmed(downloadedShows: string[] = []) {
  const { client, asked } = catalogueClient(LISTS);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const source = {
    client,
    queryClient,
    downloadedShows: downloadedShows.map((id) => ShowId.parse(id)),
    layouts: HOME_LAYOUTS,
  };
  return { source, asked };
}

describe('warmReads', () => {
  it('reads every list a tab draws', async () => {
    const { source, asked } = warmed();

    await warmReads(source);

    expect(asked).toEqual(
      expect.arrayContaining([
        '/movies?view=card',
        '/shows?view=card',
        '/libraries',
        '/my-list',
        '/continue',
      ]),
    );
    const layouts = encodeURIComponent(HOME_LAYOUTS.join(','));
    expect(asked).toContainEqual(expect.stringContaining(`/home?view=card&layouts=${layouts}`));
  });

  it('asks for a list once the one before it is in', async () => {
    const films = deferred<unknown>();
    const { client, asked } = catalogueClient({ ...LISTS, '/movies?view=card': films.promise });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const warming = warmReads({
      client,
      queryClient,
      downloadedShows: [],
      layouts: HOME_LAYOUTS,
    });
    await vi.waitFor(() => expect(asked).toContain('/movies?view=card'));
    const meanwhile = [...asked];

    films.resolve([]);
    await warming;

    expect(meanwhile).not.toContain('/shows?view=card');
    expect(asked).toContain('/shows?view=card');
  });

  it('reads the pages of the saved film and of the shows saved, watched or downloaded', async () => {
    const { source, asked } = warmed(['s9']);

    await warmReads(source);

    expect(asked).toEqual(
      expect.arrayContaining(['/items/m1', '/shows/s1', '/shows/s2', '/shows/s9']),
    );
    expect(asked).toContain('/shows/s2/up-next');
    expect(asked).not.toContain('/items/m2');
  });

  it('reads the title being watched, for its player to open at once', async () => {
    const { source, asked } = warmed();

    await warmReads(source);

    expect(asked).toContain('/items/s2-s1e3');
  });

  it('leaves a read answered moments ago alone', async () => {
    const { source, asked } = warmed();
    await warmReads(source);
    const before = asked.length;

    await warmReads(source);

    expect(asked.slice(before).filter((path) => path in LISTS)).toEqual([]);
  });
});

describe('detailTargets', () => {
  it('names nothing before the lists are in', () => {
    const { source } = warmed();

    expect(detailTargets(source)).toEqual({ items: [], shows: [] });
  });

  it('names a show once however many lists carry it', async () => {
    const { source } = warmed(['s2', 's2']);

    await warmReads(source);

    expect(detailTargets(source).shows).toEqual(['s2', 's1']);
  });
});
