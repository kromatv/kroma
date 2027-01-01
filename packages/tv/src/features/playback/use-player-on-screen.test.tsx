import { createQueryClient } from '@kromatv/client/query';
import { Room } from '@kromatv/client/together';
import { FlagsProvider } from '@kromatv/core/react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import { TvClientProvider, TvNavProvider, useNav } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { usePlayerOnScreen } from './use-player-on-screen.hook';

const ADA = { id: '7', name: 'Ada Moreau', seen: [] };
const ROOM = Room.parse({
  id: 'r1',
  itemId: 'm',
  phase: 'playing',
  anchor: { positionMs: 0, atServerMs: 0 },
  seq: 1,
  members: [],
});
const SONG = { title: 'Paper Boats', startMs: 0, endMs: 60_000 };

function television({ offered = true, room }: { offered?: boolean; room?: Room } = {}) {
  const client = createQueryClient({ baseUrl: 'http://server.test' });
  const asked = vi.spyOn(client.media, 'onScreen').mockResolvedValue({ songs: [SONG] });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <FlagsProvider value={{ onScreen: offered }}>
      <TvClientProvider client={client}>
        <TvNavProvider screens={stubScreens()}>{children}</TvNavProvider>
      </TvClientProvider>
    </FlagsProvider>
  );
  const player = { item: mediaItem({}), room };
  const { result } = renderHook(() => ({ ...usePlayerOnScreen(player), nav: useNav() }), {
    wrapper,
  });
  return { result, asked };
}

describe('who is on screen, on a television', () => {
  it('is asked of the server, and somebody opens in place of the player', async () => {
    const { result } = television();
    await waitFor(() => expect(result.current.data).toEqual({ cast: [], songs: [SONG] }));

    act(() => result.current.onPerson?.(ADA));

    expect(result.current.nav.route).toEqual({ name: 'person', params: { name: 'Ada Moreau' } });
  });

  it('takes nobody out of a room', () => {
    const { result } = television({ room: ROOM });

    expect(result.current.onPerson).toBeUndefined();
  });

  it('asks nothing of a server that does not offer it', () => {
    const { asked } = television({ offered: false });

    expect(asked).not.toHaveBeenCalled();
  });
});
