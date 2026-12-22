// @vitest-environment jsdom

import type { ServerEvent } from '@kromatv/client/events';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { type Room, RoomMember } from '@kromatv/client/together';
import { fakeMedia, heldRoom, roomServer } from '@kromatv/core/test';
import { Toaster } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import {
  PlaybackBackendProvider,
  type RoomCallParts,
} from '#tv/features/playback/player/playback-backend';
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

const profile = vi.hoisted(() => ({ kids: false }));

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: { id: 'u-ana', kids: profile.kids } }),
}));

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

interface Television {
  following?: MediaItem[];
  call?: RoomCallParts;
}

function television(room?: Room, { following = [], call }: Television = {}) {
  const { backend, built } = fakeTvBackend(call);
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
  const hear = (frame: object) => {
    events.heard(Object.assign<ServerEvent, object>({ type: 'library.updated' }, frame));
  };
  const say = (now: Room, kind: string) =>
    hear({ type: 'together.room', room: now, change: { by: BEN, kind } });
  return { built, hear, say, reports, commands, together };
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

async function watching(room: Room, set?: Television) {
  const tv = television(room, set);
  await act(async () => nav.go('player', { item: movie(room.itemId), room }));
  return tv;
}

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
  sessionStorage.clear();
  profile.kids = false;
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
    const tv = await watching(heldRoom(), { following: [movie('m2')] });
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

const ben = (call: { mic: boolean; camera: boolean }) =>
  heldRoom({
    members: [
      RoomMember.parse({ userId: 'u-ana', name: 'Ana', state: 'watching' }),
      RoomMember.parse({ ...BEN, state: 'watching', call: { peer: 'tben', ...call } }),
    ],
  });

function voices() {
  const { media, connections } = fakeMedia();
  const call: RoomCallParts = { media, Face: ({ picture }) => <p>{`face ${picture.id}`}</p> };
  return { call, connections };
}

describe('the voices and faces of the others on a television', () => {
  const talks = { type: 'together.speaking', roomId: 'room-1', userId: 'u-ben', speaking: true };

  it('lowers the film while one of them talks', async () => {
    const tv = await watching(ben({ mic: true, camera: false }), voices());
    const { engine } = latest(tv.built);

    await act(async () => tv.hear(talks));
    const lowered = engine.gain;
    await act(async () => tv.hear({ ...talks, speaking: false }));

    expect(lowered).toBe(0.4);
    expect(engine.gain).toBe(1);
  });

  it('shows the face of each whose camera is on, their avatar until it comes', async () => {
    const { call, connections } = voices();
    await watching(ben({ mic: false, camera: true }), { call });
    const waiting = screen.getByRole('img', { name: 'Ben' }).textContent;

    await act(async () => connections[0]?.events?.face({ id: 'ben' }));

    expect(waiting).toBe('BE');
    expect(screen.getByText('face ben')).toBeTruthy();
  });

  it('leaves the viewer’s own face on the phone it comes from', async () => {
    const { call, connections } = voices();
    const own = { ...heldRoom().members[0], call: { peer: 'tana', mic: true, camera: true } };

    await watching(heldRoom({ members: [RoomMember.parse(own)] }), { call });

    expect(screen.queryByRole('img', { name: 'Ana' })).toBeNull();
    expect(connections).toHaveLength(0);
  });

  it('keeps the film loud on a set that plays no voices, and asks for no call', async () => {
    const tv = await watching(ben({ mic: true, camera: true }));

    await act(async () => tv.hear(talks));

    expect(latest(tv.built).engine.gain).toBe(1);
    expect(tv.together.iceServers).not.toHaveBeenCalled();
    expect(screen.queryByRole('img', { name: 'Ben' })).toBeNull();
  });
});

describe('what the others say on a television', () => {
  const said = { roomId: 'room-1', by: BEN };
  const wrote = { ...said, type: 'together.message', text: 'Look behind him', atMs: 5 };
  const reacted = { ...said, type: 'together.reaction', reaction: 'fire' };

  it('says what someone else wrote, with their name', async () => {
    const tv = await watching(heldRoom());

    await act(async () => tv.hear(wrote));

    expect(screen.getByText('Look behind him')).toBeTruthy();
    expect(screen.getByText('Ben')).toBeTruthy();
  });

  it('keeps quiet about what the viewer wrote on their phone', async () => {
    const tv = await watching(heldRoom());

    await act(async () => tv.hear({ ...wrote, by: { userId: 'u-ana', name: 'Ana' } }));

    expect(screen.queryByText('Look behind him')).toBeNull();
  });

  it('floats a reaction over the picture, with the name of who sent it', async () => {
    const tv = await watching(heldRoom());

    await act(async () => tv.hear(reacted));

    expect(screen.getByLabelText('Ben reacted: Fire')).toBeTruthy();
    expect(screen.getByText('Ben')).toBeTruthy();
  });

  it('shows a Kids profile the reactions and never a message', async () => {
    profile.kids = true;
    const tv = await watching(heldRoom());

    await act(async () => tv.hear(wrote));
    await act(async () => tv.hear(reacted));

    expect(screen.queryByText('Look behind him')).toBeNull();
    expect(screen.getByLabelText('Ben reacted: Fire')).toBeTruthy();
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
    const tv = television(undefined, { following: [movie('m2')] });
    await act(async () => nav.go('player', { item: movie('m1') }));
    const { on } = latest(tv.built);
    await act(async () => on.onReady());

    await act(async () => on.onEnded());

    expect(nav.route).toMatchObject({ name: 'player', params: { item: { id: 'm2' } } });
  });
});
