// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const playback = vi.hoisted(() => ({
  markNotInterested: vi.fn(),
  unmarkNotInterested: vi.fn(),
}));
const auth = vi.hoisted((): { user: null | { id: string }; ready: boolean } => ({
  user: null,
  ready: true,
}));

vi.mock('#web/shared/lib/auth', () => ({ useAuth: () => auth }));
vi.mock('#web/shared/lib/web-runtime', async (importOriginal) => {
  const original = await importOriginal<typeof import('#web/shared/lib/web-runtime')>();
  const { createWebTestRuntime } = await import('#web/shared/lib/web-runtime.fixture');
  const runtime = createWebTestRuntime({ playback });
  return { ...original, useWebRuntime: () => runtime };
});

import { NotInterestedProvider, useNotInterested } from './not-interested';

const M1 = ItemId.parse('m1');

let cache: QueryClient;
let held: string[] = [];

function stored(ids: string[]) {
  held = ids;
  const fetched = vi.fn(async () => Response.json(held));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <QueryClientProvider client={cache}>
      <NotInterestedProvider>{children}</NotInterestedProvider>
    </QueryClientProvider>
  );
}

function mount() {
  return renderHook(() => useNotInterested(), { wrapper });
}

beforeEach(() => {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  auth.user = { id: 'u1' };
  playback.markNotInterested.mockReset().mockImplementation(async (id: string) => {
    held = [id, ...held];
  });
  playback.unmarkNotInterested.mockReset().mockImplementation(async (id: string) => {
    held = held.filter((one) => one !== id);
  });
});

afterEach(() => {
  cache.clear();
});

describe('the titles the viewer turned down', () => {
  it('are the ones the server holds for them', async () => {
    stored(['m1', 's1']);

    const { result } = mount();
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.ids).toEqual(['m1', 's1']);
    expect(result.current.isNotInterested(M1)).toBe(true);
  });

  it('are none for a visitor, who is never asked', () => {
    const fetched = stored(['m1']);
    auth.user = null;

    const { result } = mount();

    expect(result.current.ids).toEqual([]);
    expect(result.current.ready).toBe(true);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('gain a title at once when it is turned down, and the server is told', async () => {
    stored([]);
    const { result } = mount();
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.toggle(M1));

    await waitFor(() => expect(result.current.isNotInterested(M1)).toBe(true));
    expect(playback.markNotInterested).toHaveBeenCalledWith('m1');
  });

  it('lose a title taken back, and ask the home again', async () => {
    stored(['m1']);
    const asked = vi.spyOn(cache, 'invalidateQueries');
    const { result } = mount();
    await waitFor(() => expect(result.current.isNotInterested(M1)).toBe(true));

    act(() => result.current.toggle(M1));

    await waitFor(() => expect(result.current.isNotInterested(M1)).toBe(false));
    expect(playback.unmarkNotInterested).toHaveBeenCalledWith('m1');
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(4));
  });
});

it('cannot be read outside their provider', () => {
  expect(() => renderHook(() => useNotInterested())).toThrow(/within <NotInterestedProvider>/);
});
