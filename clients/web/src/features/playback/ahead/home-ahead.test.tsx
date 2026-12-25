// @vitest-environment jsdom

import type { ItemId } from '@kromatv/client/media';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HomeAhead } from '#web/features/playback/ahead/home-ahead.component';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { person, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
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

async function point(link: HTMLElement) {
  fireEvent.mouseMove(link);
  await pass(200);
}

async function openHome() {
  vi.stubGlobal('fetch', async () => Response.json([started('left-last'), started('left-before')]));
  const page = (
    <>
      <a href="/movies/another">Another</a>
      <p>Nothing to open</p>
      <HomeAhead />
    </>
  );
  await showOnStage(page, { runtime: createWebTestRuntime({}), auth: { user: person('ana') } });
  await pass(100);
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

it('leaves the line to the title the viewer points at, as long as they do', async () => {
  await openHome();
  await pass(4000);

  await point(screen.getByText('Another'));
  expect(screen.queryByText(/ahead/)).toBeNull();
  await point(screen.getByText('Nothing to open'));

  expect(screen.getByText('left-last ahead')).toBeTruthy();
});
