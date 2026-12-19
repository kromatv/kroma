// @vitest-environment jsdom

import { ItemId, ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ watched: vi.fn(), mark: vi.fn(), unmark: vi.fn() }));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      playback: {
        watched: () => ({ queryKey: ['playback', 'watched'], queryFn: () => server.watched() }),
        continueWatching: () => ({ queryKey: ['playback', 'continue'], queryFn: () => [] }),
      },
    },
    playback: { markWatched: server.mark, unmarkWatched: server.unmark },
  }),
}));

const { useWatchedMark } = await import('./watched.hook');

const DUNE = ItemId.parse('itm_1');

function mount(id: ItemId | ShowId = DUNE) {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const asked = vi.spyOn(queries, 'invalidateQueries');
  const { result } = renderHook(() => useWatchedMark(id), { wrapper });
  return { result, asked };
}

beforeEach(() => {
  vi.clearAllMocks();
  server.watched.mockResolvedValue([]);
  server.mark.mockResolvedValue(undefined);
  server.unmark.mockResolvedValue(undefined);
});

describe('whether a title is watched', () => {
  it('reads it from the watched list', async () => {
    server.watched.mockResolvedValue(['itm_1']);

    const { result } = mount();

    await waitFor(() => expect(result.current.watched).toBe(true));
  });

  it('marks a show by its own id', async () => {
    const { result } = mount(ShowId.parse('shw_1'));
    await waitFor(() => expect(server.watched).toHaveBeenCalled());

    act(() => result.current.toggle());

    await waitFor(() => expect(server.mark).toHaveBeenCalledWith('shw_1'));
  });

  it('asks for the watched list and Continue watching again once marked', async () => {
    const { result, asked } = mount();
    await waitFor(() => expect(server.watched).toHaveBeenCalled());

    act(() => result.current.toggle());

    await waitFor(() => expect(asked).toHaveBeenCalledTimes(2));
    expect(asked.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['playback', 'watched'],
      ['playback', 'continue'],
    ]);
  });

  it('clears the mark of a watched title', async () => {
    server.watched.mockResolvedValue(['itm_1']);
    const { result } = mount();
    await waitFor(() => expect(result.current.watched).toBe(true));

    act(() => result.current.toggle());

    await waitFor(() => expect(server.unmark).toHaveBeenCalledWith(DUNE));
  });
});
