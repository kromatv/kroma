import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaCard, metadata, show } from '#tv/shared/media.fixtures';
import {
  focused,
  holdOk,
  openCatalog,
  pick,
  remote,
} from '#tv/features/catalog/catalog-stage.fixture';
import { TvGrid } from '#tv/features/catalog/tv-grid.component';

const marks = vi.hoisted(() => ({ listed: new Set<string>(), watched: new Set<string>() }));

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: (id: string) => marks.watched.has(id), toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: (id: string) => marks.listed.has(id), toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));
vi.mock('#tv/shared/providers/continue', () => ({
  useContinue: () => ({ refresh: () => undefined }),
}));

const ALIEN = mediaCard({
  id: 'm1',
  title: 'Alien',
  year: 1979,
  addedAt: '2026-01-01T00:00:00Z',
  metadata: metadata({ genres: ['Horror'], rating: 8.2 }),
});
const UP = mediaCard({
  id: 'm2',
  title: 'Up',
  year: 2009,
  addedAt: '2026-02-01T00:00:00Z',
  metadata: metadata({ genres: ['Comedy'] }),
});
const SILO = show({
  id: 's1',
  title: 'Silo',
  seasonCount: 2,
  metadata: metadata({ genres: ['Drama'] }),
});

const TITLES = ['Alien', 'Up', 'Silo'];

type Kind = 'films' | 'series' | 'mylist';

const open = (kind: Kind) =>
  openCatalog(
    { screens: { grid: TvGrid }, connection: { movies: [ALIEN, UP], shows: [SILO] } },
    (nav) => nav.go('grid', { kind }),
  );

const tiles = () =>
  screen
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? '')
    .filter((name) => TITLES.some((title) => name.startsWith(title)));

beforeEach(() => windowWidth(1920));

afterEach(() => {
  marks.listed.clear();
  marks.watched.clear();
});

describe('a browse section', () => {
  it('holds the films, the last added first', async () => {
    await open('films');

    expect(tiles()).toEqual(['Up, Movie', 'Alien, Movie']);
    expect(screen.getByText('Movies').textContent).toBe('Movies · 2');
  });

  it('holds the series', async () => {
    await open('series');

    expect(tiles()).toEqual(['Silo, Series']);
    expect(screen.getByText('Series').textContent).toBe('Series · 1');
  });

  it('holds the films, then the series, of the viewer’s list', async () => {
    marks.listed.add(SILO.id).add(ALIEN.id);

    await open('mylist');

    expect(tiles()).toEqual(['Alien, Movie', 'Silo, Series']);
  });

  it('says how to fill a list that is empty', async () => {
    await open('mylist');

    expect(screen.getByText('Your list is empty.')).toBeTruthy();
    expect(screen.queryByText('Recently added')).toBeNull();
  });

  it('puts the titles in the order picked', async () => {
    await open('films');

    await pick('Title (A-Z)');

    expect(tiles()).toEqual(['Alien, Movie', 'Up, Movie']);
  });

  it('keeps the titles of the genre picked', async () => {
    await open('films');

    await pick('Genres');
    await pick('Horror, 1 title');

    expect(tiles()).toEqual(['Alien, Movie']);
  });

  it('shows every genre again in the next section', async () => {
    const { go, nav } = await open('films');
    await pick('Genres');
    await pick('Horror, 1 title');

    await go(() => nav().swap('grid', { kind: 'series' }));

    expect(tiles()).toEqual(['Silo, Series']);
  });

  it('opens the title picked', async () => {
    const { nav } = await open('series');

    await pick('Silo, Series');

    expect(nav().route).toEqual({ name: 'show', params: { show: SILO } });
  });
});

describe('a browse section under a remote', () => {
  it('echoes the title the focus is on above the grid', async () => {
    await open('films');

    expect(focused()).toBe('Up, Movie');
    expect(screen.getByText('2009 · Comedy')).toBeTruthy();

    await remote('ArrowRight');

    expect(focused()).toBe('Alien, Movie');
    expect(screen.getByText('1979 · Horror')).toBeTruthy();
    expect(screen.getByText('8.2★')).toBeTruthy();
  });

  it('echoes the first title of the next section once it is opened', async () => {
    const { go, nav } = await open('films');
    await remote('ArrowRight');

    await go(() => nav().swap('grid', { kind: 'series' }));

    expect(screen.getByText('2 seasons · Drama')).toBeTruthy();
  });

  it('leaves for the screen it came from on Back', async () => {
    await open('films');

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('closes the menu of a held title on Back before leaving', async () => {
    await open('films');
    await holdOk();
    const offered = screen.queryByRole('dialog', { name: 'Up' });

    await remote('Escape');

    expect(offered).toBeTruthy();
    expect(tiles()).toEqual(['Up, Movie', 'Alien, Movie']);
  });
});
