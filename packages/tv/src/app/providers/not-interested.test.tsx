// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { ShowId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  NotInterestedProvider,
  useNotInterested,
} from '#tv/app/providers/not-interested.component';

const session = vi.hoisted((): { client: KromaClient | null } => ({ client: null }));
const home = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('#tv/app/providers/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, ready: true }),
}));
vi.mock('#tv/app/providers/connection', () => ({
  useConnection: () => ({ client: session.client }),
}));
vi.mock('#tv/app/providers/recommend', () => ({
  useRecommend: () => home,
}));

const SILO = ShowId.parse('s1');

afterEach(cleanup);

it('turns a title down on the server, then asks the home for its rows again', async () => {
  const playback = {
    notInterested: vi.fn(async () => []),
    markNotInterested: vi.fn(async () => undefined),
    unmarkNotInterested: vi.fn(async () => undefined),
  };
  session.client = fakeClient({ playback });
  const { result } = renderHook(() => useNotInterested(), { wrapper: NotInterestedProvider });
  await waitFor(() => expect(playback.notInterested).toHaveBeenCalled());

  act(() => result.current.toggle(SILO));

  expect(result.current.has(SILO)).toBe(true);
  expect(playback.markNotInterested).toHaveBeenCalledWith(SILO);
  await waitFor(() => expect(home.refresh).toHaveBeenCalledOnce());
});
