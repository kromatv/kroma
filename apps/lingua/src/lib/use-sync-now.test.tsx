// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiAnswering, refuses } from './api.fixture';
import { usePollWhileReading } from './use-poll-while-reading.hook';
import { useSyncNow } from './use-sync-now.hook';
import type { SyncState } from './views';

const READING: SyncState = { kind: 'reading', progress: { done: 40, total: 90 } };
const CURRENT: SyncState = { kind: 'current' };

const busy = refuses(409, 'Another pass holds it');

const holds = (sync: SyncState) => () =>
  Promise.resolve(
    Response.json({ id: 'acme/app', branch: 'main', checkedAt: 1, sync, configError: null }),
  );

function inTurn(...answers: (() => Promise<Response>)[]) {
  let round = 0;
  return apiAnswering({
    'POST /api/sync': () => {
      const answer = answers[Math.min(round, answers.length - 1)] ?? busy;
      round += 1;
      return answer();
    },
  });
}

function onPage<T>(hook: () => T) {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory(),
  });
  const reload = vi.spyOn(router, 'invalidate').mockResolvedValue(undefined);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RouterContextProvider router={router}>{children}</RouterContextProvider>
  );
  return { ...renderHook(hook, { wrapper }), reload };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a sync started by hand', () => {
  it('asks again 0.4 s after an answer that is not the whole branch', async () => {
    const asked = inTurn(holds(READING), holds(CURRENT));
    const { result, reload } = onPage(() => useSyncNow('acme/app'));

    act(() => void result.current.run());
    await wait(399);
    const [meanwhile, askedSoFar] = [result.current, asked.length];
    await wait(1);

    expect(askedSoFar).toBe(1);
    expect(meanwhile).toMatchObject({ running: true, live: { sync: READING } });
    expect(asked).toHaveLength(2);
    expect(result.current).toMatchObject({ running: false, live: { sync: CURRENT } });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('waits 2 s for another pass that holds the repository', async () => {
    const asked = inTurn(busy, holds(CURRENT));
    const { result } = onPage(() => useSyncNow('acme/app'));

    act(() => void result.current.run());
    await wait(1999);
    const askedSoFar = asked.length;
    await wait(1);

    expect(askedSoFar).toBe(1);
    expect(asked).toHaveLength(2);
    expect(result.current).toMatchObject({ running: false, error: null });
  });

  it('gives up after 40 rounds', async () => {
    const asked = inTurn(holds(READING));
    const { result } = onPage(() => useSyncNow('acme/app'));

    act(() => void result.current.run());
    await wait(60_000);

    expect(asked).toHaveLength(40);
    expect(result.current.running).toBe(false);
  });

  it('stops at the first refusal, and forgets it when started again', async () => {
    const asked = inTurn(refuses(500, 'GitHub is down'), holds(CURRENT));
    const { result } = onPage(() => useSyncNow('acme/app'));

    await act(() => result.current.run());
    const refused = result.current;
    await act(() => result.current.run());

    expect(refused).toMatchObject({ running: false, live: null, error: 'GitHub is down' });
    expect(result.current).toMatchObject({ error: null, live: { sync: CURRENT } });
    expect(asked).toHaveLength(2);
  });
});

describe('a page with a sync under way', () => {
  it('loads its data again every three seconds, until it leaves', async () => {
    const { reload, unmount } = onPage(() => usePollWhileReading([CURRENT, READING]));

    await wait(6000);
    const loads = reload.mock.calls.length;
    unmount();
    await wait(6000);

    expect(loads).toBe(2);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('stays as it is while nothing reads', async () => {
    const { reload } = onPage(() => usePollWhileReading([CURRENT]));

    await wait(6000);

    expect(reload).not.toHaveBeenCalled();
  });
});
