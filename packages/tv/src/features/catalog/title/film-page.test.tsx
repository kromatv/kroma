import type { MediaItem } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  remote,
  walk,
} from '#tv/features/catalog/catalog-stage.fixture';
import { mediaCard, mediaItem, metadata, video } from '#tv/shared/media.fixtures';
import { TvMovie } from './title-screens.component';

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));

const MANN = { name: 'Michael Mann', job: 'Director', profileUrl: '/mann.jpg' };

const HEAT = mediaItem({
  id: 'heat',
  title: 'Heat',
  year: 1995,
  durationMs: 170 * 60_000,
  video: video({ width: 3840, height: 2160 }),
  metadata: metadata({
    cast: [
      { name: 'Al Pacino', character: 'Vincent Hanna', profileUrl: null },
      { name: 'Robert De Niro', character: 'Neil McCauley', profileUrl: null },
    ],
    crew: [MANN],
  }),
});

const byMann = (id: string, title: string) =>
  mediaItem({ id, title, metadata: metadata({ crew: [MANN] }) });

const COLLATERAL = byMann('collateral', 'Collateral');

const ALIKE = [
  mediaCard({ id: 'ronin', title: 'Ronin' }),
  mediaCard({ id: 'thief', title: 'Thief' }),
];

const HITS = {
  name: MANN.name,
  results: [HEAT, COLLATERAL].map((item) => ({ type: 'movie' as const, item })),
};

function Switched() {
  return (
    <FlagsProvider value={{ newTitlePages: true }}>
      <TvMovie />
    </FlagsProvider>
  );
}

const words = (label: string) =>
  within(screen.getByLabelText(label))
    .getAllByText(/./)
    .map(({ textContent }) => textContent)
    .slice(-2);

async function openFilm(item: MediaItem = HEAT) {
  const client = catalogClient({
    media: {
      item: async () => item,
      people: async () => HITS,
      similarCards: async () => ALIKE,
      aiSuggest: () => Promise.reject(new Error('none')),
    },
  });
  await openCatalog({ screens: { movie: Switched }, client }, (nav) =>
    nav.go('movie', { item: mediaCard({ id: item.id, title: item.title }) }),
  );
  await screen.findByText('Similar titles');
}

describe('the new page of a film on a television', () => {
  it('starts on the play button, over what its file offers', async () => {
    await openFilm();

    expect(focused()).toBe('Play');
    expect(screen.getByText(/^4K/)).toBeTruthy();
  });

  it('walks down to the people, what the director also made, then what is like it', async () => {
    await openFilm();

    const walked = await walk(['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown']);

    expect(walked).toEqual([
      'Michael Mann, Director',
      'Also directed by Michael Mann',
      'Collateral',
      'Ronin',
    ]);
  });

  it('sets four people to a line, the fifth under the first', async () => {
    const cast = ['Al Pacino', 'Val Kilmer', 'Jon Voight', 'Ashley Judd'].map((name) => ({ name }));
    await openFilm(mediaItem({ ...HEAT, metadata: metadata({ cast, crew: [MANN] }) }));

    const walked = await walk(['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown']);

    expect(walked).toEqual([
      'Michael Mann, Director',
      'Al Pacino',
      'Michael Mann, Director',
      'Ashley Judd',
    ]);
  });

  it('turns the pictures of what is like it to the one the remote is on', async () => {
    await openFilm(mediaItem({ ...HEAT, metadata: null }));
    await remote('ArrowDown');
    const first = screen.queryByRole('heading', { name: 'Ronin' });

    await remote('ArrowRight');

    expect(first).not.toBeNull();
    expect(await screen.findByRole('heading', { name: 'Thief' })).toBeTruthy();
    expect(focused()).toBe('Thief');
  });

  it('tells the part of an actor over their name, and the name of who made it over their work', async () => {
    await openFilm();

    expect(words('Vincent Hanna, Al Pacino')).toEqual(['Vincent Hanna', 'Al Pacino']);
    expect(words('Michael Mann, Director')).toEqual(['Michael Mann', 'Director']);
  });

  it('leads to the page of the person the remote is on', async () => {
    await openFilm();
    await remote('ArrowDown');

    await pick('Vincent Hanna, Al Pacino');

    expect(screen.getByText('screen:person')).toBeTruthy();
  });

  it('leaves out the people and the director where nobody is known', async () => {
    await openFilm(mediaItem({ ...HEAT, metadata: null }));

    const walked = await walk(['ArrowDown']);

    expect(walked).toEqual(['Ronin']);
  });

  it('goes back where it was opened from', async () => {
    await openFilm();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });
});
