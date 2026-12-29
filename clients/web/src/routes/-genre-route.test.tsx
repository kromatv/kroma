import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { measure } from '#web/shared/ui/page/measure.fixture';
import { visit } from './-catalog-route-stage.fixture';

vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => true,
}));

const { Route } = await import('./_app.genres.$id');

const film = (title: string, genres: string[]) =>
  mediaItem({
    id: title,
    title,
    metadata: {
      provider: 'tmdb',
      tmdbId: 1,
      title,
      overview: null,
      genres,
      tmdbUrl: 'https://www.themoviedb.org/movie/1',
    },
  });

class QuietResizeObserver {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', QuietResizeObserver);
  windowWidth(1280);
  titleServer({
    'GET /movies': [film('Dune', ['Drama', 'Science Fiction']), film('Up', ['Animation'])],
    'GET /shows': [],
  });
});

async function open(id: string) {
  await visit(Route, '/genres/$id', `/genres/${id}`);
  measure(1200);
}

it('goes from one genre to another without a step back', async () => {
  await open('18');
  const before = screen.getByRole('heading', { level: 1 }).textContent;

  await press('Genres');
  await press('Animation, 1 title');

  expect(before).toBe('Drama');
  expect((await screen.findByRole('heading', { name: 'Animation' })).textContent).toBe('Animation');
});

it('lights the genre of the page among the others', async () => {
  await open('18');

  await press('Genres');

  const lit = screen.getAllByRole('button', { pressed: true });
  expect(lit.map((tile) => tile.getAttribute('aria-label'))).toEqual(['Drama, 1 title']);
});
