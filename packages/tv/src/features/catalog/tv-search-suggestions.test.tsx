import type { CardSection, SearchResponse } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { focused, holdOk, pick, walk } from '#tv/features/catalog/catalog-stage.fixture';
import { found, mount, movie, series, type } from '#tv/features/catalog/tv-search.fixtures';
import { scrollByHand, scrollerOf } from '#tv/shared/hand-scroll.fixture';

const home = vi.hoisted((): { sections: CardSection[] } => ({ sections: [] }));

vi.mock('#tv/shared/providers/recommend', () => ({ useRecommend: () => home }));
vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));
vi.mock('#tv/shared/providers/continue', () => ({
  useContinue: () => ({ refresh: () => undefined }),
}));

const films = (count: number): CardSection['items'] =>
  Array.from({ length: count }, (_, at) => ({
    type: 'movie',
    item: movie(`m${at}`, `Film ${at + 1}`),
  }));

const FOR_YOU: CardSection = {
  id: 'for-you',
  title: 'For you',
  layout: 'rail',
  notes: {},
  arrivals: {},
  items: films(14),
};

const answers = (query: string) =>
  Promise.resolve<SearchResponse>(
    found({ type: 'movie', item: movie(`hit-${query}`, `Found by ${query}`) }),
  );

const LIBRARY = {
  movies: [movie('m1', 'Dune', 'Horror'), movie('m2', 'Arrival', 'Comedy')],
  shows: [series('s1', 'Silo', 'Horror')],
};

beforeEach(() => {
  home.sections = [FOR_YOU];
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
});

describe('the search screen before a word is typed', () => {
  it('offers the first twelve titles picked for the viewer', () => {
    mount();

    expect(screen.getByRole('heading', { name: 'For you' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Film \d+$/ })).toHaveLength(12);
  });

  it('puts them beside the keys, and opens the one picked', async () => {
    const { nav } = mount({ remote: true });

    await walk(Array.from({ length: 10 }, () => 'ArrowRight'));
    const reached = focused();
    await pick('Film 1');

    expect(reached).toBe('Film 1');
    expect(nav().route.name).toBe('movie');
  });

  it('opens the menu of one held under OK', async () => {
    mount({ remote: true });
    await walk(Array.from({ length: 10 }, () => 'ArrowRight'));

    await holdOk();

    expect(screen.getByRole('dialog', { name: 'Film 1' })).toBeTruthy();
  });

  it('says what a search can find where the server has no title to offer', () => {
    home.sections = [];
    mount();

    expect(screen.getByText(/a title, a genre or an actor/)).toBeTruthy();
    expect(screen.queryByText('Browse by genre')).toBeNull();
  });

  it('opens a genre of the library without a word typed', async () => {
    const { nav } = mount(LIBRARY);
    const genres = screen.getAllByRole('button', { name: /^(Horror|Comedy)$/ });

    await pick('Horror');

    expect(genres.map(({ textContent }) => textContent)).toEqual(['Horror', 'Comedy']);
    expect(nav().route).toEqual({ name: 'genre', params: { slug: 'horror' } });
  });

  it('offers the nine most common genres of a large library', () => {
    const movies = Array.from({ length: 11 }, (_, at) => movie(`g${at}`, `G${at}`, `Genre ${at}`));
    mount({ movies });

    expect(screen.getAllByRole('button', { name: /^Genre \d+$/ })).toHaveLength(9);
  });
});

describe('the search screen once a search is answered', () => {
  it('keeps the suggestions until the answer comes, then puts the results in their place', async () => {
    mount({ search: () => answers('b') });
    type('B');
    const waiting = screen.queryByText('For you');

    await screen.findByRole('button', { name: 'Found by b' });

    expect(waiting).toBeTruthy();
    expect(screen.queryByText('No results')).toBeNull();
    expect(screen.queryByText('For you')).toBeNull();
  });

  it('opens the next answer at its top where the last one was scrolled', async () => {
    let query = 'b';
    mount({ search: () => answers(query) });
    type('B');
    await screen.findByRole('button', { name: 'Found by b' });
    await scrollByHand('In your library', 400);
    const scrolled = scrollerOf('In your library').scrollTop;

    query = 'bl';
    type('L');
    await screen.findByRole('button', { name: 'Found by bl' });

    expect(scrolled).toBe(400);
    expect(scrollerOf('In your library').scrollTop).toBe(0);
  });

  it('keeps the pane it drew while it stands at its top', async () => {
    mount({ search: () => answers('b') });
    const pane = scrollerOf('For you');

    type('B');
    await screen.findByRole('button', { name: 'Found by b' });

    expect(scrollerOf('In your library')).toBe(pane);
  });
});
