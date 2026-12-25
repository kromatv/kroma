// @vitest-environment jsdom

import type { ItemId } from '@kromatv/client/media';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PointedAhead } from '#web/features/playback/ahead/pointed-ahead.component';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { person, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const hold = vi.hoisted(() => ({ isFar: true }));

vi.mock('#web/features/playback/ahead/film-ahead.component', () => ({
  FilmAhead: ({ id }: { id: ItemId }) => <p>{`${id} ahead`}</p>,
}));
vi.mock('#web/features/playback/ahead/use-far-away.hook', () => ({
  useFarAway: () => hold.isFar,
}));

const SHOW = {
  id: 'a-show',
  title: 'A show',
  year: 2022,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  seasonCount: 1,
  episodeCount: 1,
};

const answers: Record<string, unknown> = {
  '/api/shows/a-show': { show: SHOW, seasons: [] },
  '/api/shows/a-show/up-next': { item: mediaItem({ id: 'its-episode' }), resume: true },
  '/api/shows': [],
};

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function openPage() {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const answer = answers[pathname];
    return answer ? Response.json(answer) : new Response(null, { status: 404 });
  });
  const page = (
    <>
      <a href="/movies/a-film">
        <span>A film</span>
      </a>
      <a href="/watch/an-episode">Play</a>
      <a href="/shows/a-show">A show</a>
      <a href="/movies">All films</a>
      <a href="/people/someone">Someone</a>
      <p>Nothing to open</p>
      <PointedAhead />
    </>
  );
  await showOnStage(page, { runtime: createWebTestRuntime({}), auth: { user: person('ana') } });
}

const ready = () => screen.queryByText(/ahead$/)?.textContent ?? null;

beforeEach(() => {
  hold.isFar = true;
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('gets a film ready once the mouse has rested on its poster', async () => {
  await openPage();

  fireEvent.mouseMove(screen.getByText('A film'));
  await pass(199);
  expect(ready()).toBeNull();
  fireEvent.mouseMove(screen.getByText('A film'));
  await pass(1);

  expect(ready()).toBe('a-film ahead');
});

it('gets ready sooner what a Play button opens', async () => {
  await openPage();

  fireEvent.mouseMove(screen.getByText('Play'));
  await pass(50);

  expect(ready()).toBe('an-episode ahead');
});

it('gets ready the episode a show goes on with', async () => {
  await openPage();

  fireEvent.mouseMove(screen.getByText('A show'));
  await pass(200);
  await pass(100);

  expect(ready()).toBe('its-episode ahead');
});

it('gets ready the title the keyboard is on', async () => {
  await openPage();

  fireEvent.focusIn(screen.getByText('A film'));
  await pass(200);

  expect(ready()).toBe('a-film ahead');
});

it.each(['All films', 'Someone', 'Nothing to open'])(
  'forgets the film once the mouse rests on %s',
  async (elsewhere) => {
    await openPage();
    fireEvent.mouseMove(screen.getByText('A film'));
    await pass(200);

    fireEvent.mouseMove(screen.getByText(elsewhere));
    await pass(200);

    expect(ready()).toBeNull();
  },
);

it('leaves alone a film the mouse only passes over', async () => {
  await openPage();

  fireEvent.mouseMove(screen.getByText('A film'));
  await pass(199);
  fireEvent.mouseMove(screen.getByText('Nothing to open'));
  await pass(1000);

  expect(ready()).toBeNull();
});

it('gets nothing ready where the server is near', async () => {
  hold.isFar = false;
  await openPage();

  fireEvent.mouseMove(screen.getByText('A film'));
  await pass(200);

  expect(ready()).toBeNull();
});
