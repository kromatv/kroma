// @vitest-environment jsdom

import { onScreen } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { pageHost } from '#web/shared/lib/providers/page-stage.fixture';
import { measure } from '#web/shared/ui/page/measure.fixture';
import { load, visit } from './-catalog-route-stage.fixture';

const session = vi.hoisted(() => ({ signedIn: true }));

vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => session.signedIn,
}));

const { Route } = await import('./_app.genres.index');

const Pending = Route.options.pendingComponent ?? (() => null);

const open = () => visit(Route, '/genres', '/genres');

const film = (title: string, genres: string[], backdropUrl?: string) =>
  mediaItem({
    id: title,
    title,
    metadata: {
      provider: 'tmdb',
      tmdbId: 1,
      title,
      overview: null,
      genres,
      backdropUrl,
      tmdbUrl: 'https://www.themoviedb.org/movie/1',
    },
  });

const LIBRARY = {
  'GET /movies': [
    film('Dune', ['Drama', 'Science Fiction'], '/api/images/dune.webp'),
    film('Aftersun', ['Drama']),
  ],
  'GET /shows': [],
};

const tiles = () =>
  screen.getAllByRole('link').map((tile) => [tile.getAttribute('href'), tile.textContent]);

beforeEach(() => {
  session.signedIn = true;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('names every genre of the library, with how many titles it holds', async () => {
  titleServer(LIBRARY);

  await open();
  measure(1200);

  expect(tiles()).toEqual([
    ['/genres/18', 'Drama2 titles'],
    ['/genres/878', 'Science Fiction1 title'],
  ]);
});

it('puts the picture of one of its titles behind a genre, where one has any', async () => {
  titleServer(LIBRARY);

  await open();
  measure(1200);

  const pictures = [...document.querySelectorAll('img')].map((picture) => picture.src);
  expect(pictures).toHaveLength(2);
  expect(pictures.every((src) => src.includes('/api/images/dune.webp'))).toBe(true);
});

it('stands tiles in while the library is on its way', async () => {
  const { container } = pageHost.render(onScreen(<Pending />));
  measure(1200);

  expect(screen.getByRole('heading', { name: 'Genres' })).toBeTruthy();
  expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(10);
});

it('says there is no genre while the library has none', async () => {
  titleServer({ 'GET /movies': [], 'GET /shows': [] });

  await open();

  expect(await screen.findByText('No genres yet.')).toBeTruthy();
});

it('asks for no title before somebody is signed in', async () => {
  session.signedIn = false;
  const asked = titleServer(LIBRARY);

  await load(Route, '/genres', '/genres');

  expect(asked).toEqual([]);
});
