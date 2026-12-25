// @vitest-environment jsdom

import { RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { usePagesAtHand } from '#web/app/use-pages-at-hand.hook';
import { memoryRouter } from '#web/shared/lib/navigation/memory-router.fixture';

const prepareShaka = vi.hoisted(() => vi.fn());

vi.mock('#web/features/playback/engine/shaka-engine', () => ({ prepareShaka }));

const blank = () => null;

function Page() {
  usePagesAtHand();
  return null;
}

async function open() {
  const pages = { '/movies/$id': blank, '/shows/$id': blank, '/watch/$id': blank };
  const router = await memoryRouter({ '/start': Page, ...pages }, { at: '/start' });
  const fetchCode = vi.spyOn(router, 'loadRouteChunk');
  render(<RouterProvider router={router} />);
  return fetchCode;
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  prepareShaka.mockClear();
});

afterEach(cleanup);

it('fetches the pages of a title and the player once the first page has settled', async () => {
  const fetchCode = await open();
  await pass(2999);
  expect(prepareShaka).not.toHaveBeenCalled();

  await pass(1);

  expect(prepareShaka).toHaveBeenCalledTimes(1);
  expect(fetchCode.mock.calls.map(([route]) => route.fullPath)).toEqual(
    expect.arrayContaining(['/movies/$id', '/shows/$id', '/watch/$id']),
  );
});

it('leaves them for later when that page is gone before', async () => {
  await open();
  await pass(1000);

  cleanup();
  await pass(5000);

  expect(prepareShaka).not.toHaveBeenCalled();
});

it('leaves a page that cannot be fetched to whoever opens it', async () => {
  const fetchCode = await open();
  fetchCode.mockRejectedValue(new Error('offline'));

  await pass(3000);

  expect(fetchCode).toHaveBeenCalled();
});
