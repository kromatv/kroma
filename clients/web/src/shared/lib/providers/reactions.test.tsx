// @vitest-environment jsdom

import { ItemId, ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Said {
  id: string;
  reaction: string;
}

const playback = vi.hoisted(() => ({ react: vi.fn(), unreact: vi.fn() }));
const auth = vi.hoisted((): { user: null | { id: string }; ready: boolean } => ({
  user: null,
  ready: true,
}));

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => auth }));
vi.mock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const original = await importOriginal<typeof import('#web/shared/lib/providers/web-runtime')>();
  const { createWebTestRuntime } = await import('#web/shared/lib/providers/web-runtime.fixture');
  const runtime = createWebTestRuntime({ playback });
  return { ...original, useWebRuntime: () => runtime };
});

import { ReactionsProvider, useNotInterested, useReactions } from './reactions';

const M1 = ItemId.parse('m1');
const S1 = ShowId.parse('s1');

let cache: QueryClient;
let held: Said[] = [];

function stored(said: Said[]) {
  held = said;
  const fetched = vi.fn(async () => Response.json(held));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <QueryClientProvider client={cache}>
      <ReactionsProvider>{children}</ReactionsProvider>
    </QueryClientProvider>
  );
}

function mount() {
  return renderHook(() => useReactions(), { wrapper });
}

beforeEach(() => {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  auth.user = { id: 'u1' };
  playback.react.mockReset().mockImplementation(async (id: string, reaction: string) => {
    held = [{ id, reaction }, ...held.filter((one) => one.id !== id)];
  });
  playback.unreact.mockReset().mockImplementation(async (id: string) => {
    held = held.filter((one) => one.id !== id);
  });
});

afterEach(() => {
  cache.clear();
});

describe('what the viewer said of each title', () => {
  it('is what the server holds for them', async () => {
    stored([
      { id: 'm1', reaction: 'love' },
      { id: 's1', reaction: 'not-for-me' },
    ]);

    const { result } = mount();
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.reactionOf(M1)).toBe('love');
    expect(result.current.reactionOf(S1)).toBe('not-for-me');
  });

  it('is nothing for a visitor, who is never asked', () => {
    const fetched = stored([{ id: 'm1', reaction: 'like' }]);
    auth.user = null;

    const { result } = mount();

    expect(result.current.reactionOf(M1)).toBeNull();
    expect(result.current.ready).toBe(true);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('changes at once when a new reaction replaces the last, and the server is told', async () => {
    stored([{ id: 'm1', reaction: 'not-for-me' }]);
    const { result } = mount();
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.react(M1, 'love'));

    await waitFor(() => expect(result.current.reactionOf(M1)).toBe('love'));
    expect(playback.react).toHaveBeenCalledWith('m1', 'love');
  });

  it('forgets a reaction taken back, and asks the home again', async () => {
    stored([{ id: 'm1', reaction: 'like' }]);
    const asked = vi.spyOn(cache, 'invalidateQueries');
    const { result } = mount();
    await waitFor(() => expect(result.current.reactionOf(M1)).toBe('like'));

    act(() => result.current.react(M1, null));

    await waitFor(() => expect(result.current.reactionOf(M1)).toBeNull());
    expect(playback.unreact).toHaveBeenCalledWith('m1');
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(4));
  });
});

function mountRefused() {
  return renderHook(() => useNotInterested(), { wrapper });
}

describe('the titles the viewer finds not for them', () => {
  it('are only the reactions that say so', async () => {
    stored([
      { id: 'm1', reaction: 'love' },
      { id: 's1', reaction: 'not-for-me' },
    ]);

    const { result } = mountRefused();
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.ids).toEqual(['s1']);
    expect(result.current.isNotInterested(M1)).toBe(false);
  });

  it('take in a loved title turned down in place of the love', async () => {
    stored([{ id: 'm1', reaction: 'love' }]);
    const { result } = mountRefused();
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.toggle(M1));

    await waitFor(() => expect(result.current.isNotInterested(M1)).toBe(true));
    expect(playback.react).toHaveBeenCalledWith('m1', 'not-for-me');
  });

  it('let a title go when it is taken back', async () => {
    stored([{ id: 's1', reaction: 'not-for-me' }]);
    const { result } = mountRefused();
    await waitFor(() => expect(result.current.isNotInterested(S1)).toBe(true));

    act(() => result.current.toggle(S1));

    await waitFor(() => expect(result.current.isNotInterested(S1)).toBe(false));
    expect(playback.unreact).toHaveBeenCalledWith('s1');
  });
});

it('cannot be read outside their provider', () => {
  expect(() => renderHook(() => useReactions())).toThrow(/within <ReactionsProvider>/);
});
