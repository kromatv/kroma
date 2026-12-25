// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HomeAhead } from '#web/features/playback/ahead/home-ahead.component';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { person, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

vi.mock('#web/features/playback/ahead/film-ahead.component', () => ({
  FilmAhead: ({ id }: { id: ItemId }) => <p>{`${id} ahead`}</p>,
}));

const started = (id: string) => ({
  item: mediaItem({ id }),
  positionMs: 60_000,
  durationMs: 600_000,
  updatedAt: '2026-01-01T00:00:00Z',
});

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function pointAt({ queries, queryClient }: WebRuntime, id: string) {
  queryClient.setQueryData(queries.catalogQueries.pointedAt().queryKey, ItemId.parse(id));
}

async function openHome(runtime = createWebTestRuntime({})) {
  vi.stubGlobal('fetch', async () => Response.json([started('left-last'), started('left-before')]));
  await showOnStage(<HomeAhead />, { runtime, auth: { user: person('ana') } });
  await pass(100);
  return runtime;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('gets ready what the viewer left last, once the page has settled', async () => {
  await openHome();
  expect(screen.queryByText(/ahead/)).toBeNull();

  await pass(4000);

  expect(screen.getByText('left-last ahead')).toBeTruthy();
});

it('gets ready at once the title whose Play is pointed at', async () => {
  const runtime = await openHome();

  pointAt(runtime, 'pointed');
  await pass(100);

  expect(screen.getByText('pointed ahead')).toBeTruthy();
});

it('forgets what was pointed at before the page opened', async () => {
  const runtime = createWebTestRuntime({});
  pointAt(runtime, 'earlier');
  await pass(1000);

  await openHome(runtime);
  await pass(4000);

  expect(screen.getByText('left-last ahead')).toBeTruthy();
});
