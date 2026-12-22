// @vitest-environment jsdom

import type { ServerEvent } from '@kromatv/client/events';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import type { Room } from '@kromatv/client/together';
import { heldRoom, roomServer } from '@kromatv/core/test';
import { Toaster } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { PlaybackBackendProvider } from '#tv/features/playback/player/playback-backend';
import { fakeTvBackend } from '#tv/features/playback/player/tv-backend.fixture';
import { TvPlayer } from '#tv/features/playback/tv-player.component';
import {
  type TvNav,
  TvClientProvider,
  TvNavProvider,
  TvOutlet,
  useNav,
} from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { CastPlaybackProvider } from '#tv/shared/cast/cast-bridge';
import { createEventTap } from '#tv/shared/events/event-tap';
import { EnvProvider } from '#tv/shared/providers/env';

vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => ({ user: { id: 'u-ana' } }) }));

const inputHost = createInputTestHost();
const BEN = { userId: 'u-ben', name: 'Ben' };

let nav: TvNav;
function Capture() {
  const current = useNav();
  useEffect(() => {
    nav = current;
  });
  return null;
}

function television(room?: Room, following: MediaItem[] = []) {
  const { backend, built } = fakeTvBackend();
  const { together, server, reports, commands } = roomServer(room);
  const client = fakeClient({
    together,
    server,
    subtitles: {
      downloaded: async () => [],
      generations: async () => [],
      capabilities: () => new Promise(() => undefined),
    },
    media: {
      item: async (id) => movie(id),
      chapters: async () => [],
      similar: async () => [],
      storyboard: () => new Promise(() => undefined),
      artwork: {
        posterFor: () => 'poster',
        backdropFor: () => 'still',
        resolve: () => null,
      },
    },
    playback: {
      following: async () => following,
      save: async () => ({ watched: false }),
      markWatched: async () => undefined,
    },
  });
  const Player = () => (
    <PlaybackBackendProvider value={backend}>
      <TvPlayer />
    </PlaybackBackendProvider>
  );
  const events = createEventTap();
  inputHost.render(
    onScreen(
      <EnvProvider platform="Tizen">
        <CastPlaybackProvider>
          <ConnectionProvider value={connectionWith({ client, events })}>
            <TvClientProvider client={client}>
              <TvNavProvider screens={stubScreens({ player: Player })}>
                <Capture />
                <TvOutlet />
                <Toaster />
              </TvNavProvider>
            </TvClientProvider>
          </ConnectionProvider>
        </CastPlaybackProvider>
      </EnvProvider>,
      { remote: true },
    ),
  );
  const say = (now: Room, kind: string) => {
    const change = { by: BEN, kind };
    events.heard(
      Object.assign<ServerEvent, object>(
        { type: 'library.updated' },
        { type: 'together.room', room: now, change },
      ),
    );
  };
  return { built, say, reports, commands, together };
}

async function press(key: string) {
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const latest = (built: ReturnType<typeof television>['built']) => {
  const last = built.at(-1);
  if (!last) {
    throw new Error('the player built no engine');
  }
  return last;
};

async function watching(room: Room, following?: MediaItem[]) {
  const tv = television(room, following);
  await act(async () => nav.go('player', { item: movie(room.itemId), room }));
  return tv;
}

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
  sessionStorage.clear();
});

describe('the television player in a room', () => {
  it('opens the title where the others are', async () => {
    const tv = await watching(heldRoom());

    expect(latest(tv.built).engine.at).toBe(30);
  });

  it('plays when someone else in the room plays, and says who', async () => {
    const tv = await watching(heldRoom());
    const { engine, on } = latest(tv.built);
    await act(async () => on.onReady());
    expect(engine.paused).toBe(true);

    const room = heldRoom({
      phase: 'playing',
      seq: 5,
      anchor: { positionMs: 30_000, atServerMs: Date.now() },
    });
    await act(async () => tv.say(room, 'play'));

    expect(engine.paused).toBe(false);
    expect(screen.getByText(/Ben/)).toBeTruthy();
  });

  it('shows who is watching', async () => {
    await watching(heldRoom());

    expect(screen.getByRole('group', { name: '1 person watching' })).toBeTruthy();
  });

  it('asks the room to play when the remote does', async () => {
    const tv = await watching(heldRoom());
    await act(async () => latest(tv.built).on.onReady());

    await press('MediaPlayPause');

    expect(tv.commands).toEqual([{ type: 'play', seq: 4 }]);
  });

  it('takes everyone to the next episode', async () => {
    const tv = await watching(heldRoom(), [movie('m2')]);
    const { on } = latest(tv.built);
    await act(async () => on.onReady());

    await act(async () => on.onEnded());

    expect(tv.together.watch).toHaveBeenCalledWith('room-1', { itemId: 'm2', seq: 4 });
    expect(nav.route).toMatchObject({ params: { item: { id: 'm1' } } });
  });

  it('opens the title the room moves on to', async () => {
    const tv = await watching(heldRoom());

    const room = heldRoom({ itemId: ItemId.parse('m2'), seq: 5 });
    await act(async () => tv.say(room, 'watch'));

    expect(nav.route).toMatchObject({ name: 'player', params: { item: { id: 'm2' }, room } });
  });
});

describe('the television player alone', () => {
  it('asks nothing of any room', async () => {
    const tv = television();

    await act(async () => nav.go('player', { item: movie('m1') }));

    expect(latest(tv.built).engine.at).toBe(0);
    expect(tv.reports).toEqual([]);
    expect(screen.queryByRole('group', { name: /watching/ })).toBeNull();
  });

  it('goes on to the next episode', async () => {
    const tv = television(undefined, [movie('m2')]);
    await act(async () => nav.go('player', { item: movie('m1') }));
    const { on } = latest(tv.built);
    await act(async () => on.onReady());

    await act(async () => on.onEnded());

    expect(nav.route).toMatchObject({ name: 'player', params: { item: { id: 'm2' } } });
  });
});
