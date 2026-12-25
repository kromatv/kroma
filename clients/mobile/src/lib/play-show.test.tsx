// @vitest-environment jsdom

import { ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ play: vi.fn(async () => undefined), upNext: vi.fn() }));

vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: phone.play }) }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      playback: {
        upNext: (id: string) => ({
          queryKey: ['up-next', id],
          queryFn: phone.upNext,
          retry: false,
        }),
      },
    },
  }),
}));

const { usePlayShow } = await import('./play-show.hook');

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function playShow() {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  return renderHook(() => usePlayShow(), { wrapper }).result.current(ShowId.parse('s1'));
}

it('plays the episode the viewer is at', async () => {
  phone.upNext.mockResolvedValue({ item: { id: 'e4' }, resume: true });

  await expect(playShow()).resolves.toBe(true);

  expect(phone.play).toHaveBeenCalledExactlyOnceWith('e4');
});

it.each([
  ['nothing is left to play', async () => null],
  ['the server does not say', async () => Promise.reject(new Error('offline'))],
])('plays nothing when %s', async (_case, answer) => {
  phone.upNext.mockImplementation(answer);

  await expect(playShow()).resolves.toBe(false);

  expect(phone.play).not.toHaveBeenCalled();
});
