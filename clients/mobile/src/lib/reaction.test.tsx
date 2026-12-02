// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  reactions: vi.fn(),
  react: vi.fn(),
  unreact: vi.fn(),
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
        reactions: () => ({
          queryKey: ['playback', 'reactions'],
          queryFn: () => server.reactions(),
        }),
      },
    },
    playback: { react: server.react, unreact: server.unreact },
  }),
}));

const { useReaction } = await import('./reaction.hook');

const DUNE = ItemId.parse('itm_1');

function mount() {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const asked = vi.spyOn(queries, 'invalidateQueries');
  const { result } = renderHook(() => useReaction(DUNE), { wrapper });
  return { result, asked };
}

beforeEach(() => {
  vi.clearAllMocks();
  server.reactions.mockResolvedValue([]);
  server.react.mockResolvedValue(undefined);
  server.unreact.mockResolvedValue(undefined);
});

describe('rating a title', () => {
  it('reads the reaction the viewer holds on this title', async () => {
    server.reactions.mockResolvedValue([
      { id: 'itm_2', reaction: 'like' },
      { id: 'itm_1', reaction: 'love' },
    ]);

    const { result } = mount();

    await waitFor(() => expect(result.current.reaction).toBe('love'));
  });

  it('holds nothing on a title the viewer said nothing of', async () => {
    server.reactions.mockResolvedValue([{ id: 'itm_2', reaction: 'like' }]);

    const { result } = mount();

    await waitFor(() => expect(server.reactions).toHaveBeenCalled());
    expect(result.current.reaction).toBeNull();
  });

  it('tells the server the choice, then asks the home and the reactions again', async () => {
    const { result, asked } = mount();
    await waitFor(() => expect(server.reactions).toHaveBeenCalled());

    act(() => result.current.choose('like'));

    await waitFor(() => expect(asked).toHaveBeenCalledTimes(2));
    expect(server.react).toHaveBeenCalledWith(DUNE, 'like');
    expect(asked.mock.calls.map(([filters]) => filters?.queryKey?.[1])).toEqual([
      'homeCards',
      'reactions',
    ]);
  });

  it('takes the reaction back when the choice is none', async () => {
    server.reactions.mockResolvedValue([{ id: 'itm_1', reaction: 'not-for-me' }]);
    const { result } = mount();
    await waitFor(() => expect(result.current.reaction).toBe('not-for-me'));

    act(() => result.current.choose(null));

    await waitFor(() => expect(server.unreact).toHaveBeenCalledWith(DUNE));
    expect(server.react).not.toHaveBeenCalled();
  });

  it('wears the choice while the server takes it', async () => {
    const { result } = mount();
    await waitFor(() => expect(server.reactions).toHaveBeenCalled());

    server.react.mockReturnValue(new Promise(() => {}));

    act(() => result.current.choose('love'));

    await waitFor(() => expect(result.current.reaction).toBe('love'));
  });

  it('leaves the home alone when the server refuses', async () => {
    server.react.mockRejectedValue(new Error('offline'));
    const { result, asked } = mount();
    await waitFor(() => expect(server.reactions).toHaveBeenCalled());

    act(() => result.current.choose('like'));

    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
    expect(asked.mock.calls[0]?.[0]?.queryKey?.[1]).toBe('reactions');
  });
});
