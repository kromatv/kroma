import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCommands, listedCommands } from '#web/shared/lib/commands/command-menu.fixture';
import { useLibrarySearchCommands } from './use-library-search-commands.hook';

const mocks = vi.hoisted(() => {
  const none: string[] = [];
  return {
    query: '',
    watched: none,
    listed: none,
    search: vi.fn(),
    toggleWatched: vi.fn(),
    toggleList: vi.fn(),
    refused: none,
    toggleRefused: vi.fn(),
  };
});
vi.mock('@kromatv/ui', () => ({ useT: () => (key: string) => key }));
vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({
    client: {
      media: {
        search: mocks.search,
        artwork: { posterFor: () => 'item-poster', showPosterFor: () => 'show-poster' },
      },
    },
  }),
}));
vi.mock('#web/shared/lib/providers/watched', () => ({
  useWatched: () => ({
    isWatched: (id: string) => mocks.watched.includes(id),
    toggleWatched: mocks.toggleWatched,
  }),
}));
vi.mock('#web/shared/lib/providers/mylist', () => ({
  useMyList: () => ({
    inList: (id: string) => mocks.listed.includes(id),
    toggle: mocks.toggleList,
  }),
}));
vi.mock('#web/shared/lib/providers/reactions', () => ({
  useNotInterested: () => ({
    isNotInterested: (id: string) => mocks.refused.includes(id),
    toggle: mocks.toggleRefused,
  }),
}));
vi.mock('#web/shared/lib/commands/command-menu', async () => ({
  useCommandQuery: () => mocks.query,
  useCommands: (await import('#web/shared/lib/commands/command-menu.fixture')).useFakeCommands,
}));

const MOVIE = {
  type: 'movie',
  item: { id: 'm1', kind: 'movie', title: 'Dune', year: 2021, durationMs: 9_960_000 },
};
const SHOW = { type: 'show', show: { id: 's1', title: 'Dark', year: 2017, seasonCount: 3 } };
const EPISODE = {
  type: 'episode',
  item: {
    id: 'e1',
    kind: 'episode',
    title: 'Fichier',
    episodeTitle: 'Secrets',
    showId: 's1',
    showTitle: 'Dark',
    season: 1,
    episode: 2,
  },
};

const ORPHAN = { type: 'episode', item: { id: 'e2', title: 'Pilote' } };

const undated = (metadata: object) => ({
  type: 'show',
  show: { ...SHOW.show, year: null, metadata },
});

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function typing(query: string, ...results: unknown[]) {
  mocks.query = query;
  mocks.search.mockResolvedValue({ results });
  renderHook(() => useLibrarySearchCommands(), { wrapper });
  await waitFor(() => expect(mocks.search).toHaveBeenCalled());
  await waitFor(() => expect(titles()).toHaveLength(results.length));
}

const titles = () => listedCommands().filter((row) => row.group === 'commands.groupTitles');
const wayOut = () => listedCommands().find((row) => row.to === '/search');

beforeEach(() => {
  forgetCommands();
  mocks.watched = [];
  mocks.listed = [];
  mocks.refused = [];
});

const actionLabels = () => titles()[0]?.actions?.map((one) => one && one.label);

describe('useLibrarySearchCommands', () => {
  it('offers nothing before anything is typed', () => {
    mocks.query = '';

    renderHook(() => useLibrarySearchCommands(), { wrapper });

    expect(listedCommands()).toEqual([]);
  });

  it('does not ask the server about a single letter', async () => {
    mocks.query = 'd';

    renderHook(() => useLibrarySearchCommands(), { wrapper });
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('asks the library for a handful of titles once the query holds still', async () => {
    await typing('dune', MOVIE);

    expect(mocks.search).toHaveBeenCalledWith('dune', { limit: 6 });
  });

  it.each<[string, object, object]>([
    [
      'opens a movie on its own page, with its year and how long it runs',
      MOVIE,
      {
        label: 'Dune',
        image: 'item-poster',
        subtitle: 'content.film · 2021 · format.runtimeHours',
        to: '/movies/$id',
        params: { id: 'm1' },
      },
    ],
    [
      'opens a show on its own page, with its year and how many seasons it has',
      SHOW,
      {
        label: 'Dark',
        image: 'show-poster',
        subtitle: 'content.series · 2017 · content.seasonCount',
        to: '/shows/$id',
        params: { id: 's1' },
      },
    ],
    [
      'opens an episode on that season of its show, under its own title and its number',
      EPISODE,
      {
        label: 'Secrets',
        subtitle: 'Dark · S01E02',
        to: '/shows/$id',
        params: { id: 's1' },
        search: { season: 1 },
        hash: 'episodes',
      },
    ],
    [
      'opens the show alone for an episode of no known season',
      { ...EPISODE, item: { ...EPISODE.item, season: null } },
      { search: undefined, hash: 'episodes' },
    ],
    [
      'opens an episode with no show on its own page',
      ORPHAN,
      { to: '/movies/$id', params: { id: 'e2' } },
    ],
  ])('%s', async (_, hit, row) => {
    await typing('dune', hit);

    expect(titles()[0]).toMatchObject(row);
  });

  it.each<[string, object, string]>([
    [
      'takes a show’s year from its release date when it has no year of its own',
      undated({ releaseDate: '2005-03-24' }),
      'content.series · 2005 · content.seasonCount',
    ],
    [
      'leaves out the year when not even its release date is known',
      undated({}),
      'content.series · content.seasonCount',
    ],
    [
      'leaves out a runtime too short to print as anything but zero',
      { type: 'movie', item: { ...MOVIE.item, durationMs: 12_000 } },
      'content.film · 2021',
    ],
    [
      'leaves out what it does not know rather than a gap',
      { type: 'movie', item: { id: 'm3', kind: 'video', title: 'Holiday', year: null } },
      '',
    ],
  ])('%s', async (_, hit, subtitle) => {
    await typing('dune', hit);

    expect(titles()[0]?.subtitle).toBe(subtitle);
  });

  it.each([
    ['says a title was already watched', ['m1'], 'content.watched'],
    ['says nothing of a title not watched yet', [], undefined],
  ])('%s', async (_, watched, meta) => {
    mocks.watched = watched;

    await typing('dune', MOVIE);

    expect(titles()[0]?.meta).toBe(meta);
  });

  it('gives each title an id of its own, since two can share a route', async () => {
    await typing('du', MOVIE, { type: 'movie', item: { id: 'm2', title: 'Dune' } });

    expect(new Set(titles().map((row) => row.id)).size).toBe(2);
  });

  it.each([
    ['keeps every hit when none is named what was typed, as in a cast', 'tom hardy', true],
    ['leaves every hit to match once one is named what was typed', 'dun', false],
    ['counts a typo the menu forgives as being named what was typed', 'dnue', false],
  ])('%s', async (_, query, always) => {
    await typing(query, MOVIE, SHOW);

    expect(titles().map((row) => row.always)).toEqual([always, always]);
  });

  it.each<[string, object, string[]]>([
    [
      'a movie be played, listed, marked as watched and turned down',
      MOVIE,
      ['play', 'addToList', 'markWatched', 'notInterested'],
    ],
    [
      'a show be listed, marked as watched and turned down, having nothing to play yet',
      SHOW,
      ['addToList', 'markWatched', 'notInterested'],
    ],
    ['an episode be played and marked as watched', EPISODE, ['play', 'markWatched']],
  ])('lets %s', async (_, hit, actions) => {
    await typing('dune', hit);

    expect(actionLabels()).toEqual(actions.map((action) => `content.${action}`));
  });

  it.each([
    ['a movie opens on its details', MOVIE, 'commands.actionOpenTitle'],
    ['a show opens on its details', SHOW, 'commands.actionOpenTitle'],
    ['an episode opens on its show, which is where it goes', EPISODE, 'commands.actionOpenShow'],
    ['an episode with no show opens on its details', ORPHAN, 'commands.actionOpenTitle'],
  ])('says %s', async (_, hit, label) => {
    await typing('dune', hit);

    expect(titles()[0]?.primaryLabel).toBe(label);
  });

  it('says the search page shows the results', () => {
    mocks.query = 'inception';

    renderHook(() => useLibrarySearchCommands(), { wrapper });

    expect(wayOut()?.primaryLabel).toBe('commands.actionSeeResults');
  });

  it('plays a title on the player', async () => {
    await typing('dune', MOVIE);

    expect(titles()[0]?.actions?.[0]).toMatchObject({ to: '/watch/$id', params: { id: 'm1' } });
  });

  it.each<['listed' | 'refused' | 'watched', string, string]>([
    ['listed', 'take a title off the list when it is on it', 'content.removeFromList'],
    ['refused', 'recommend a title turned down again', 'content.interestedAgain'],
    ['watched', 'unmark a title already watched', 'content.markUnwatched'],
  ])('with a title %s, offers to %s', async (marked, _, label) => {
    mocks[marked] = ['m1'];

    await typing('dune', MOVIE);

    expect(actionLabels()).toContain(label);
  });

  it('adds a title to the list when asked', async () => {
    await typing('dune', MOVIE);
    const add = titles()[0]?.actions?.[1];

    if (add && 'run' in add) {
      await add.run?.();
    }

    expect(mocks.toggleList).toHaveBeenCalledWith('m1');
  });

  it('offers the search page on exactly what is typed', () => {
    mocks.query = '  inception ';

    renderHook(() => useLibrarySearchCommands(), { wrapper });

    expect(wayOut()).toMatchObject({
      meta: 'inception',
      always: true,
      search: { q: 'inception', type: 'all' },
    });
  });
});
