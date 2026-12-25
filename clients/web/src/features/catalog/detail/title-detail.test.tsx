// @vitest-environment jsdom

import type { ItemId, MediaItem } from '@kromatv/client/media';
import type { Cast } from '@kromatv/ui';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { castSession, mediaItem, receiver } from '#web/shared/lib/cast/cast.fixture';
import type { SimilarTarget, TitleView } from '#web/shared/lib/catalog/title-view';
import { TitleDetail } from './title-detail.component';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import {
  heldFilm,
  heldSeason,
  heldShow,
  showOnTitlePage,
  TAKEN_REQUEST,
  titleServer,
  wantedFilm,
} from './title-stage.fixture';

const tv = vi.hoisted((): { cast: Cast | null } => ({ cast: null }));

vi.mock('@kromatv/ui', async (importOriginal) => {
  const kit = await importOriginal<typeof import('@kromatv/ui')>();
  return { ...kit, useCast: () => tv.cast ?? kit.useCast() };
});

const Together = ({ item, title }: Readonly<{ item: MediaItem | null; title: string }>) => (
  <p>{`together: ${title}, ${item ? item.id : 'nothing to play'}`}</p>
);

const Ahead = ({ id }: Readonly<{ id: ItemId }>) => <p>{`ahead: ${id}`}</p>;

type Page = Omit<Parameters<typeof TitleDetail>[0], 'initial' | 'together'>;

const show = (view: TitleView, props: Page = {}) =>
  showOnTitlePage(<TitleDetail initial={view} together={Together} {...props} />);

const neighbour = (over: Partial<SimilarTarget> = {}): SimilarTarget => ({
  key: 'n1',
  title: 'Arrival',
  poster: '',
  genre: 'Film',
  localId: null,
  tmdbId: null,
  kind: 'movie',
  ...over,
});

beforeEach(() => {
  tv.cast = null;
  titleServer();
});

afterEach(cleanup);

describe('what a shell gets ready before Play', () => {
  it('is told what Play would open', async () => {
    await show(heldFilm(), { ahead: Ahead });

    expect(screen.getByText('ahead: it1')).toBeTruthy();
  });

  it('is told of nothing for a title nobody has on disk', async () => {
    await show(wantedFilm(), { ahead: Ahead });

    expect(screen.queryByText(/^ahead/)).toBeNull();
  });
});

describe('a film in the library', () => {
  it('names its genres above its title', async () => {
    await show(heldFilm({ genres: ['Sci-Fi', 'Adventure'] }));

    expect(screen.getByText('Sci-Fi · Adventure')).toBeTruthy();
  });

  it('plays on this device when no television is driven', async () => {
    const router = await show(heldFilm());

    await press('Play');

    expect(router.state.location.pathname).toBe('/watch/it1');
  });

  it('plays on the television the viewer is driving', async () => {
    const playOn = vi.fn(async () => null);
    tv.cast = castSession({ active: receiver(), playOn });
    const router = await show(heldFilm());

    await press('Play');

    expect(playOn).toHaveBeenCalledWith('tv-salon-01', 'it1');
    expect(router.state.location.pathname).toBe('/start');
  });

  it('goes back to the films when it was opened directly', async () => {
    const router = await show(heldFilm());

    await press('Back');

    expect(router.state.location.pathname).toBe('/movies');
  });

  it('offers to watch it together', async () => {
    await show(heldFilm());

    expect(screen.getByText('together: Dune, it1')).toBeTruthy();
  });

  it('suggests titles like it once the server has some', async () => {
    titleServer({
      'GET /items/it1/ai-suggest': {
        id: 'ai',
        title: 'More sand',
        layout: 'rail',
        items: [{ type: 'movie', item: mediaItem({ id: 'it2', title: 'Lawrence of Arabia' }) }],
      },
    });

    await show(heldFilm());

    expect(await screen.findByRole('heading', { name: 'More sand' })).toBeTruthy();
  });

  it('names its cast', async () => {
    await show(heldFilm({ cast: [{ name: 'Zendaya', character: 'Chani' }] }));

    expect(screen.getByRole('heading', { name: 'Cast' })).toBeTruthy();
    expect(screen.getByText('Chani')).toBeTruthy();
  });
});

describe('a title nobody has on disk', () => {
  it('goes back to the search when it was opened directly', async () => {
    const router = await show(wantedFilm());

    await press('Back');

    expect(router.state.location.pathname).toBe('/search');
  });

  it('asks the server for it, and says where the request is', async () => {
    const asked = titleServer({ 'POST /requests': TAKEN_REQUEST });
    await show(wantedFilm());

    await press('Request');

    expect(asked).toContainEqual({
      call: 'POST /requests',
      body: { kind: 'movie', tmdbId: 438631, seasons: null },
    });
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });

  it('says why the request was refused', async () => {
    titleServer({
      'POST /requests': Response.json({ error: 'Too many requests today' }, { status: 429 }),
    });
    await show(wantedFilm());

    await press('Request');

    expect(await screen.findByText('Too many requests today')).toBeTruthy();
  });

  it('has nothing for the server to suggest', async () => {
    const asked = titleServer();

    await show(wantedFilm());

    expect(asked.map((one) => one.call).join()).not.toContain('ai-suggest');
    expect(screen.getByText('together: Dune, nothing to play')).toBeTruthy();
  });
});

describe('a show in the library', () => {
  it('goes back to the shows when it was opened directly', async () => {
    const router = await show(heldShow());

    await press('Back');

    expect(router.state.location.pathname).toBe('/shows');
  });

  it('opens on the season the address names', async () => {
    await show(heldShow({ seasons: [heldSeason(1), heldSeason(2)] }), { season: 2 });

    expect(screen.getByText('1. Part 2.1')).toBeTruthy();
  });

  it('plays the episode pressed', async () => {
    const router = await show(heldShow());

    await press('Part 1.1');

    expect(router.state.location.pathname).toBe('/watch/s1e1');
  });
});

describe('the similar titles', () => {
  it.each([
    ['a film in the library', { localId: 'm2' }, '/movies/m2'],
    ['a show in the library', { localId: 's2', kind: 'show' as const }, '/shows/s2'],
    ['a film TMDB knows', { tmdbId: 329865 }, '/discover/movie/329865'],
    ['a show TMDB knows', { tmdbId: 1396, kind: 'show' as const }, '/discover/tv/1396'],
  ])('lead to %s', async (_, over, path) => {
    await show(heldFilm({ similar: [neighbour(over)] }));

    expect(screen.getByRole('link', { name: 'Arrival' }).getAttribute('href')).toBe(path);
  });

  it('lead nowhere for a title nothing is known of', async () => {
    await show(heldFilm({ similar: [neighbour()] }));

    expect(screen.queryByRole('link', { name: 'Arrival' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Similar titles' })).toBeTruthy();
  });

  it('are the ones the page was handed over the ones of the title', async () => {
    await show(heldFilm({ similar: [neighbour()] }), {
      similar: [neighbour({ title: 'Blade Runner', localId: 'm3' })],
    });

    expect(screen.getByRole('link', { name: 'Blade Runner' })).toBeTruthy();
    expect(screen.queryByText('Arrival')).toBeNull();
  });
});
