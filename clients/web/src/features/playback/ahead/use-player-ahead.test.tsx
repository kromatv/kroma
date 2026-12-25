// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { usePlayerAhead } from '#web/features/playback/ahead/use-player-ahead.hook';
import { memoryRouter } from '#web/shared/lib/navigation/memory-router.fixture';
import {
  PageProviders,
  pendingAnswer,
  settled,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';

vi.mock('#web/features/playback/engine/shaka-engine', () => ({ prepareShaka: vi.fn() }));

const FILM = ItemId.parse('it1');
const NEXT = ItemId.parse('it2');

function Page() {
  const [id, setId] = useState(FILM);
  return (
    <>
      <button type="button" onClick={() => setId(NEXT)}>
        Next
      </button>
      <p>{`${id} ${usePlayerAhead(id) ? 'ready' : 'on its way'}`}</p>
    </>
  );
}

function open(router: Awaited<ReturnType<typeof memoryRouter>>) {
  render(
    <PageProviders runtime={createWebTestRuntime({})}>
      <RouterProvider router={router} />
    </PageProviders>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', async () => Response.json(mediaItem()));
});

afterEach(cleanup);

it('tells when the player and its page are in', async () => {
  const router = await memoryRouter({ '/start': Page }, { at: '/start' });
  const { promise, answer } = pendingAnswer<undefined>();
  vi.spyOn(router, 'preloadRoute').mockReturnValue(promise);
  open(router);
  await screen.findByText('it1 on its way');

  answer(undefined);

  expect(await screen.findByText('it1 ready')).toBeTruthy();
});

it('tells of the film it is asked about now', async () => {
  const router = await memoryRouter({ '/start': Page }, { at: '/start' });
  const first = pendingAnswer<undefined>();
  const next = pendingAnswer<undefined>();
  vi.spyOn(router, 'preloadRoute')
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(next.promise);
  open(router);
  fireEvent.click(await screen.findByText('Next'));

  next.answer(undefined);
  await screen.findByText('it2 ready');
  first.answer(undefined);
  await act(settled);

  expect(screen.getByText('it2 ready')).toBeTruthy();
});
