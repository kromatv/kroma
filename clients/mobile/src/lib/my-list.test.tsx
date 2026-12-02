// @vitest-environment jsdom

import { ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ list: vi.fn(), add: vi.fn(), remove: vi.fn() }));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      playback: {
        myList: () => ({ queryKey: ['playback', 'myList'], queryFn: () => server.list() }),
      },
    },
    playback: { addToList: server.add, removeFromList: server.remove },
  }),
}));

const { useMyList } = await import('./my-list.hook');

const SEVERANCE = ShowId.parse('shw_1');

function mount() {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const asked = vi.spyOn(queries, 'invalidateQueries');
  const { result } = renderHook(() => useMyList(SEVERANCE), { wrapper });
  return { result, asked };
}

beforeEach(() => {
  vi.clearAllMocks();
  server.list.mockResolvedValue([]);
  server.add.mockResolvedValue(undefined);
  server.remove.mockResolvedValue(undefined);
});

describe('My List from a title page', () => {
  it('reads whether the title is already on it', async () => {
    server.list.mockResolvedValue(['shw_1']);

    const { result } = mount();

    await waitFor(() => expect(result.current.inList).toBe(true));
  });

  it('puts the title on it, then asks for the list again', async () => {
    const { result, asked } = mount();
    await waitFor(() => expect(server.list).toHaveBeenCalled());

    act(() => result.current.toggle());

    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
    expect(server.add).toHaveBeenCalledWith(SEVERANCE);
    expect(asked.mock.calls[0]?.[0]?.queryKey).toEqual(['playback', 'myList']);
  });

  it('takes the title off when it was on it', async () => {
    server.list.mockResolvedValue(['shw_1']);
    const { result } = mount();
    await waitFor(() => expect(result.current.inList).toBe(true));

    act(() => result.current.toggle());

    await waitFor(() => expect(server.remove).toHaveBeenCalledWith(SEVERANCE));
  });
});
