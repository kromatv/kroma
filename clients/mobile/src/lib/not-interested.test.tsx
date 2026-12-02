// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  refused: vi.fn(),
  mark: vi.fn(),
  unmark: vi.fn(),
  home: vi.fn(),
}));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      media: {
        homeCards: (opts: { layouts: readonly string[] }) => ({
          queryKey: ['media', 'homeCards', opts],
          queryFn: () => server.home(opts),
        }),
      },
      playback: {
        notInterested: () => ({
          queryKey: ['playback', 'notInterested'],
          queryFn: () => server.refused(),
        }),
      },
    },
    playback: { markNotInterested: server.mark, unmarkNotInterested: server.unmark },
  }),
}));

const { useNotInterested } = await import('./not-interested.hook');

const DUNE = ItemId.parse('itm_1');

function mount() {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const asked = vi.spyOn(queries, 'invalidateQueries');
  const { result } = renderHook(() => useNotInterested(DUNE), { wrapper });
  return { result, asked };
}

beforeEach(() => {
  vi.clearAllMocks();
  server.refused.mockResolvedValue([]);
  server.mark.mockResolvedValue(undefined);
  server.unmark.mockResolvedValue(undefined);
});

describe('turning a title down', () => {
  it('reads whether the viewer already did', async () => {
    server.refused.mockResolvedValue(['itm_1']);

    const { result } = mount();

    await waitFor(() => expect(result.current.refused).toBe(true));
  });

  it('tells the server, then asks the home and the list again', async () => {
    const { result, asked } = mount();
    await waitFor(() => expect(server.refused).toHaveBeenCalled());

    act(() => result.current.toggle());

    await waitFor(() => expect(asked).toHaveBeenCalledTimes(2));
    expect(server.mark).toHaveBeenCalledWith(DUNE);
    expect(asked.mock.calls.map(([filters]) => filters?.queryKey?.[1])).toEqual([
      'homeCards',
      'notInterested',
    ]);
  });

  it('takes it back when the viewer had', async () => {
    server.refused.mockResolvedValue(['itm_1']);
    const { result } = mount();
    await waitFor(() => expect(result.current.refused).toBe(true));

    act(() => result.current.toggle());

    await waitFor(() => expect(server.unmark).toHaveBeenCalledWith(DUNE));
  });

  it('leaves the home alone when the server refuses', async () => {
    server.mark.mockRejectedValue(new Error('offline'));
    const { result, asked } = mount();
    await waitFor(() => expect(server.refused).toHaveBeenCalled());

    act(() => result.current.toggle());

    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
    expect(asked.mock.calls[0]?.[0]?.queryKey?.[1]).toBe('notInterested');
  });
});
