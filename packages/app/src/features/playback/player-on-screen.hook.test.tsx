import { ItemId } from '@kromatv/client/media';
import { createQueryClient } from '@kromatv/client/query';
import { FlagsProvider } from '@kromatv/core/react';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { usePlayerOnScreen } from './player-on-screen.hook';

const FILM = ItemId.parse('m1');
const SONG = { title: 'Paper Boats', startMs: 0, endMs: 60_000 };

function playerOf(
  asked: Parameters<typeof usePlayerOnScreen>[1],
  { offered = true }: { offered?: boolean } = {},
) {
  const client = createQueryClient({ baseUrl: 'http://server.test' });
  const onScreen = vi.spyOn(client.media, 'onScreen').mockResolvedValue({ songs: [SONG] });
  const openPerson = vi.fn();
  const platform = testPlatform({ client, openPerson });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <FlagsProvider value={{ onScreen: offered }}>
      <AppPlatformContext value={platform}>{children}</AppPlatformContext>
    </FlagsProvider>
  );
  const { result } = renderHook(() => usePlayerOnScreen(FILM, asked), { wrapper });
  return { result, onScreen, openPerson };
}

describe('usePlayerOnScreen', () => {
  it('asks who is on screen and opens the page of somebody', async () => {
    const { result, openPerson } = playerOf({ inRoom: false });

    await waitFor(() => expect(result.current.data).toEqual({ cast: [], songs: [SONG] }));

    expect(result.current.onPerson).toBe(openPerson);
  });

  it('takes nobody out of a room', () => {
    const { result } = playerOf({ inRoom: true });

    expect(result.current.onPerson).toBeUndefined();
  });

  it.each([
    ['the server does not offer it', { inRoom: false }, { offered: false }],
    ['the title plays with no server', { inRoom: false, online: false }, {}],
  ])('asks nothing when %s', (_, asked, server) => {
    const { onScreen } = playerOf(asked, server);

    expect(onScreen).not.toHaveBeenCalled();
  });
});
