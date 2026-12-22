// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mediaCard, metadata, show } from '#tv/shared/media.fixtures';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  remote,
} from '#tv/features/catalog/catalog-stage.fixture';
import { TvGenres } from '#tv/features/catalog/tv-genres.component';

const film = (id: string, genre: string) =>
  mediaCard({ id, title: id, metadata: metadata({ genres: [genre] }) });

const LIBRARY = {
  movies: [film('m1', 'Comedy'), film('m2', 'Horror')],
  shows: [show({ id: 's1', metadata: metadata({ genres: ['Horror'] }) })],
};

const open = (connection: { movies: typeof LIBRARY.movies; shows: typeof LIBRARY.shows }) => {
  const client = catalogClient({ media: { artwork: { backdropFor: () => 'backdrop' } } });
  return openCatalog({ screens: { genres: TvGenres }, connection, client }, (nav) =>
    nav.go('genres'),
  );
};

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(cleanup);

describe('TvGenres', () => {
  it('lists every genre the loaded catalogue carries, with how many titles each has', async () => {
    await open(LIBRARY);

    expect(screen.getByText('Horror')).toBeTruthy();
    expect(screen.getByText('2 titles')).toBeTruthy();
    expect(screen.getByText('Comedy')).toBeTruthy();
    expect(screen.getByText('1 title')).toBeTruthy();
  });

  it('starts the remote on the most common one', async () => {
    await open(LIBRARY);
    const first = focused();

    await remote('ArrowRight');

    expect(first).toContain('Horror');
    expect(focused()).toContain('Comedy');
  });

  it('drills into the genre that was pressed', async () => {
    const { nav } = await open(LIBRARY);

    await pick(/Horror/);

    expect(nav().route).toEqual({ name: 'genre', params: { slug: 'horror' } });
  });

  it('leaves for the screen it came from on Back', async () => {
    await open(LIBRARY);

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('says so when the catalogue carries none', async () => {
    await open({ movies: [], shows: [] });

    expect(screen.getByText('No genres yet.')).toBeTruthy();
  });
});
