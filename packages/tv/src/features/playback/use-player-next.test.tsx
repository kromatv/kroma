// @vitest-environment jsdom

import { ItemId, type MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import type { Room } from '@kromatv/client/together';
import { heldRoom, startedSession } from '@kromatv/core/test';
import { I18nProvider } from '@kromatv/ui';
import { Toaster } from '@kromatv/ui/kit';
import { act, cleanup, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode, ContextType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerRoomContext } from '#tv/features/playback/room/player-room';
import { usePlayerNext } from '#tv/features/playback/use-player-next.hook';
import { TvClientProvider } from '#tv/shared/navigation/router';
import { movie } from '#tv/shared/playback/engine.fixture';

const FILM = movie('m1');

interface Shown {
  following?: () => Promise<MediaItem[]>;
  item?: (id: string) => Promise<MediaItem>;
  still?: string | null;
  room?: Room;
}

const leave: (() => void)[] = [];

interface StageProps {
  client: ReturnType<typeof fakeClient>;
  seat: ContextType<typeof PlayerRoomContext>;
  children: ReactNode;
}

function Stage({ client, seat, children }: Readonly<StageProps>) {
  return (
    <I18nProvider locale="en">
      <TvClientProvider client={client}>
        <PlayerRoomContext value={seat}>
          {children}
          <Toaster />
        </PlayerRoomContext>
      </TvClientProvider>
    </I18nProvider>
  );
}

function player({ following, item, still = null, room }: Shown = {}) {
  const swap = vi.fn();
  const client = fakeClient({
    playback: { following: following ?? (async () => []) },
    media: {
      item: item ?? (async (id) => movie(id)),
      similar: async () => [],
      artwork: { backdropFor: () => still, posterFor: () => 'poster' },
    },
  });
  const session = room ? startedSession(room).session : null;
  leave.push(() => session?.stop());
  const seat = { session, startSec: 0, see: () => undefined };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Stage client={client} seat={seat}>
      {children}
    </Stage>
  );
  return { ...renderHook(() => usePlayerNext(FILM, { swap }), { wrapper }), swap };
}

afterEach(() => {
  cleanup();
  leave.splice(0).forEach((stop) => stop());
});

describe('the card of the next title', () => {
  it('names the episode and shows its still', async () => {
    const next = { ...movie('e2'), season: 1, episode: 2, episodeTitle: 'The Kingsroad' };
    const { result } = player({ following: async () => [next], still: 'still' });

    await waitFor(() => expect(result.current.card).not.toBeNull());

    expect(result.current.card).toEqual({
      title: 'The Kingsroad',
      subtitle: 'S1 E2',
      posterUrl: 'still',
    });
  });

  it('names the title and shows its poster where it is no episode', async () => {
    const { result } = player({ following: async () => [movie('m2')] });

    await waitFor(() => expect(result.current.card).not.toBeNull());

    expect(result.current.card).toEqual({
      title: 'Clock',
      subtitle: undefined,
      posterUrl: 'poster',
    });
  });

  it('is not there while the server cannot say what follows', async () => {
    const following = vi.fn(() => Promise.reject(new Error('down')));
    const { result } = player({ following });

    await waitFor(() => expect(following).toHaveBeenCalled());

    expect(result.current.card).toBeNull();
    expect(result.current.playNext).toBeUndefined();
  });
});

describe('going on to another title', () => {
  it('leaves for it once, however often it is asked', async () => {
    const { result, swap } = player({ following: async () => [movie('m2'), movie('m3')] });
    await waitFor(() => expect(result.current.playNext).toBeDefined());

    act(() => result.current.playNext?.());
    act(() => result.current.playItem(ItemId.parse('m3')));

    expect(swap).toHaveBeenCalledExactlyOnceWith({ item: movie('m2') });
  });

  it('stays on a title it was not offered', async () => {
    const { result, swap } = player();

    act(() => result.current.playItem(ItemId.parse('unknown')));

    expect(swap).not.toHaveBeenCalled();
  });

  it('says why when the title the room moved on to cannot be opened', async () => {
    const { swap } = player({
      room: heldRoom({ itemId: ItemId.parse('m2') }),
      item: () => Promise.reject(new Error('down')),
    });

    const said = await screen.findByText(
      'The server hit an unexpected error. Try again in a moment.',
    );

    expect(said).toBeTruthy();
    expect(swap).not.toHaveBeenCalled();
  });
});
