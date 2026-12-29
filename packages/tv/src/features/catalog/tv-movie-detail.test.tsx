import type { MediaItem, Section } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mediaCard, mediaItem, metadata } from '#tv/shared/media.fixtures';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  remote,
  walk,
} from '#tv/features/catalog/catalog-stage.fixture';
import { cutText, seenText } from '#tv/features/catalog/long-text.fixture';
import { pendingAnswer } from '#tv/shared/pending-answer.fixture';
import { FilmAheadProvider } from '#tv/shared/playback/film-ahead.component';
import { TvMovieDetail } from '#tv/features/catalog/tv-movie-detail.component';

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));

const PLOT = 'A duke takes a desert planet.';
const DUNE = mediaCard({
  id: 'm1',
  title: 'Dune',
  year: 2021,
  durationMs: 155 * 60_000,
  metadata: metadata({ rating: 8.1, overview: PLOT }),
});
const FULL = mediaItem({
  id: 'm1',
  title: 'Dune',
  metadata: metadata({
    cast: [{ name: 'Zendaya', character: 'Chani', profileUrl: null }],
    crew: [{ name: 'Denis Villeneuve', job: 'Director', profileUrl: null }],
  }),
});
const ARRIVAL = mediaItem({ id: 'm2', title: 'Arrival' });

const SUGGESTED: Section = {
  id: 'ai',
  title: 'More like Dune',
  reason: null,
  layout: 'rail',
  notes: {},
  arrivals: {},
  items: [{ type: 'movie', item: ARRIVAL }],
};

function open(item = async () => FULL) {
  const client = catalogClient({ media: { item, aiSuggest: async () => SUGGESTED } });
  return openCatalog({ screens: { movie: TvMovieDetail }, client }, (nav) =>
    nav.go('movie', { item: DUNE }),
  );
}

const Ahead = ({ item }: Readonly<{ item: MediaItem }>) => <p>{`${item.title} got ready`}</p>;

const ReadyPage = () => (
  <FilmAheadProvider value={{ Ahead }}>
    <TvMovieDetail />
  </FilmAheadProvider>
);

describe('a film page while it is read', () => {
  it('has the film got ready to play once its file is known', async () => {
    const { answer, land } = pendingAnswer<MediaItem>();
    const client = catalogClient({
      media: { item: () => answer, aiSuggest: async () => SUGGESTED },
    });
    const { go } = await openCatalog({ screens: { movie: ReadyPage }, client }, (nav) =>
      nav.go('movie', { item: DUNE }),
    );
    const before = screen.queryByText('Dune got ready');

    await go(() => land(FULL));

    expect(before).toBeNull();
    expect(screen.getByText('Dune got ready')).toBeTruthy();
  });
});

const faces = () => screen.getAllByRole('button', { name: /See titles with Actor/ }).length;

describe('a film page under a remote', () => {
  it('starts on the play button', async () => {
    await open();

    expect(focused()).toBe('Play');
  });

  it('walks down from the actions to the cast, then the suggestions', async () => {
    await open();

    const walked = await walk(['ArrowDown', 'ArrowDown']);

    expect(walked).toEqual(['See titles with Denis Villeneuve', 'Arrival, Movie']);
  });

  it('draws the faces that fit first, then the others as the ring gets near them', async () => {
    const cast = Array.from({ length: 18 }, (_, at) => ({
      name: `Actor ${at + 1}`,
      character: null,
      profileUrl: null,
    }));
    await open(async () => mediaItem({ id: 'm1', metadata: metadata({ cast }) }));
    const first = faces();

    await walk(['ArrowDown', ...Array.from({ length: 9 }, () => 'ArrowRight')]);

    expect(first).toBe(12);
    expect(faces()).toBe(18);
  });

  it('leaves for the screen it came from on Back', async () => {
    await open();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('closes an open menu on Back before leaving the page', async () => {
    await open();
    await pick('More');

    await remote('Escape');

    expect(screen.queryByRole('menu')).toBeNull();
    expect(seenText(PLOT)).toBeTruthy();
  });
});

describe('the summary of a film the page cuts', () => {
  it('is one press up from the buttons, and OK opens the whole of it', async () => {
    const { nav } = await open();
    cutText(PLOT);

    const above = await walk(['ArrowUp']);
    await pick(PLOT);

    expect(above).toEqual([expect.stringContaining(PLOT)]);
    expect(nav().route).toEqual({
      name: 'reading',
      params: { kicker: 'Movie', title: 'Dune', text: PLOT },
    });
  });

  it('is nowhere to stop when the page shows it whole', async () => {
    await open();

    const above = await walk(['ArrowUp']);

    expect(above).toEqual(['Play']);
  });
});

describe('a film page', () => {
  it('draws the card at once and says when the film would end', async () => {
    await open(() => new Promise(() => undefined));

    expect(screen.getByText('8.1★')).toBeTruthy();
    expect(screen.getByText('2021 · 2h35')).toBeTruthy();
    expect(screen.getByText(/if you start now/)).toBeTruthy();
    expect(screen.queryByText('Cast and crew')).toBeNull();
  });

  it('plays the file behind the card', async () => {
    const { nav } = await open();

    await pick('Play');

    expect(nav().route).toEqual({ name: 'player', params: { item: FULL } });
  });

  it('plays it as soon as it lands when it is pressed before', async () => {
    const { answer, land } = pendingAnswer<MediaItem>();
    const { nav, go } = await open(() => answer);
    await pick('Play');
    const before = nav().route.name;

    await go(() => land(FULL));

    expect(before).toBe('movie');
    expect(nav().route).toEqual({ name: 'player', params: { item: FULL } });
  });

  it('opens a person of the cast', async () => {
    const { nav } = await open();

    await pick('See titles with Zendaya');

    expect(nav().route).toEqual({ name: 'person', params: { name: 'Zendaya' } });
  });

  it('reports the film', async () => {
    const { nav } = await open();
    await pick('More');

    await pick('Report a problem', 'menuitem');

    expect(nav().route).toEqual({
      name: 'report',
      params: { kind: 'movie', id: DUNE.id, title: 'Dune' },
    });
  });
});
