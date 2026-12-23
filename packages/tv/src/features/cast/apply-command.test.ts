import { UserId } from '@kromatv/client/accounts';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import { RoomId } from '@kromatv/client/together';
import { heldRoom } from '@kromatv/core/test';
import type { PlayerController } from '@kromatv/ui';
import { describe, expect, it, vi } from 'vitest';
import { applyCastCommand, type CastDeps } from '#tv/features/cast/apply-command';
import { type CastBridge, createCastBridge } from '#tv/shared/cast/cast-bridge';

const item = (id: string) => ({ id: ItemId.parse(id), title: id }) as MediaItem;

function controller(overrides: Partial<PlayerController> = {}) {
  const calls = {
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    setAudio: vi.fn(),
    setSubtitle: vi.fn(),
  };
  const player = {
    playing: true,
    cur: 10,
    dur: 100,
    ready: true,
    waiting: false,
    audioTracks: [],
    audioIndex: 0,
    subtitles: [],
    subtitleIndex: null,
    ...calls,
    ...overrides,
  } as unknown as PlayerController;
  return { player, calls };
}

function deps(bridge: CastBridge): CastDeps & {
  nav: {
    reset: ReturnType<typeof vi.fn>;
    swap: ReturnType<typeof vi.fn>;
    home: ReturnType<typeof vi.fn>;
  };
} {
  return {
    bridge,
    client: {
      media: { item: vi.fn(async (id: string) => item(id)) },
      playback: { nextEpisode: vi.fn(async () => item('s01e02')) },
      together: { room: vi.fn(async () => heldRoom()) },
    } as unknown as CastDeps['client'],
    user: { id: UserId.parse('u-ana') },
    nav: { reset: vi.fn(), swap: vi.fn(), home: vi.fn() },
  } as never;
}

describe('play', () => {
  it('launches the title with no history behind it', async () => {
    const bridge = createCastBridge();
    const d = deps(bridge);
    await applyCastCommand({ type: 'play', itemId: ItemId.parse('it1'), positionMs: 60_000 }, d);
    expect(d.nav.reset).toHaveBeenCalledWith('player', {
      item: expect.objectContaining({ id: 'it1' }),
    });
  });

  it('seeks instead of relaunching when the TV is already on that title', async () => {
    const bridge = createCastBridge();
    const c = controller({ playing: false });
    bridge.setCastTarget({ item: item('it1'), controller: c.player });
    const d = deps(bridge);
    await applyCastCommand({ type: 'play', itemId: ItemId.parse('it1'), positionMs: 30_000 }, d);
    expect(d.nav.reset).not.toHaveBeenCalled();
    expect(c.calls.seekTo).toHaveBeenCalledWith(30);
    expect(c.calls.togglePlay).toHaveBeenCalled();
  });

  it('plays a paused film on from where it is when no position is asked', async () => {
    const bridge = createCastBridge();
    const c = controller({ playing: false, cur: 40, dur: 100 });
    bridge.setCastTarget({ item: item('it1'), controller: c.player });

    await applyCastCommand({ type: 'play', itemId: ItemId.parse('it1') }, deps(bridge));

    expect(c.calls.seekTo).not.toHaveBeenCalled();
    expect(c.calls.togglePlay).toHaveBeenCalled();
  });

  it('leaves a title that is already playing exactly where it is', async () => {
    const bridge = createCastBridge();
    const c = controller({ playing: true });
    bridge.setCastTarget({ item: item('it1'), controller: c.player });
    const d = deps(bridge);
    await applyCastCommand({ type: 'play', itemId: ItemId.parse('it1') }, d);
    expect(c.calls.seekTo).not.toHaveBeenCalled();
    expect(c.calls.togglePlay).not.toHaveBeenCalled();
    expect(d.nav.reset).not.toHaveBeenCalled();
  });

  it('launches from the start when the sender named no position', async () => {
    const bridge = createCastBridge();
    const d = deps(bridge);
    await applyCastCommand({ type: 'play', itemId: ItemId.parse('it1') }, d);
    expect(d.nav.reset).toHaveBeenCalledWith('player', {
      item: expect.objectContaining({ id: 'it1' }),
    });
  });

  it('has the player start where it would by itself when no position is asked', async () => {
    const bridge = createCastBridge();

    await applyCastCommand({ type: 'play', itemId: ItemId.parse('it1') }, deps(bridge));

    expect(bridge.takeCastSeek('it1')).toBeNull();
  });

  it('does nothing when the title cannot be resolved', async () => {
    const bridge = createCastBridge();
    const d = deps(bridge);
    (d.client.media.item as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('404'));
    await applyCastCommand({ type: 'play', itemId: ItemId.parse('gone') }, d);
    expect(d.nav.reset).not.toHaveBeenCalled();
  });
});

describe('play in a room', () => {
  const ROOM = RoomId.parse('room-1');
  const together = {
    type: 'play',
    itemId: ItemId.parse('m1'),
    positionMs: 30_000,
    roomId: ROOM,
  } as const;

  it('opens the player in the room, and leaves where it starts to the room', async () => {
    const bridge = createCastBridge();
    const d = deps(bridge);

    await applyCastCommand(together, d);

    expect(d.nav.reset).toHaveBeenCalledWith('player', {
      item: expect.objectContaining({ id: 'm1' }),
      room: heldRoom(),
    });
    expect(bridge.takeCastSeek('m1')).toBeNull();
  });

  it('opens the player in the room on a television nobody is signed in on', async () => {
    const d = { ...deps(createCastBridge()), user: null };
    Object.assign(d.client.together, { join: async () => heldRoom() });

    await applyCastCommand(together, d);

    expect(d.nav.reset).toHaveBeenCalledWith(
      'player',
      expect.objectContaining({ room: heldRoom() }),
    );
  });

  it('takes a television that plays the title alone into the room', async () => {
    const bridge = createCastBridge();
    const c = controller();
    bridge.setCastTarget({ item: item('m1'), controller: c.player });
    const d = deps(bridge);

    await applyCastCommand(together, d);

    expect(d.nav.reset).toHaveBeenCalledWith(
      'player',
      expect.objectContaining({ room: heldRoom() }),
    );
    expect(c.calls.seekTo).not.toHaveBeenCalled();
  });

  it('leaves a television that already plays in the room as it is', async () => {
    const bridge = createCastBridge();
    const c = controller();
    const room = { id: ROOM, voices: true, playNext: undefined };
    bridge.setCastTarget({ item: item('m1'), controller: c.player, room });
    const d = deps(bridge);

    await applyCastCommand(together, d);

    expect(d.nav.reset).not.toHaveBeenCalled();
    expect(c.calls.seekTo).not.toHaveBeenCalled();
  });

  it.each([
    ['is over', async () => heldRoom({ phase: 'ended' })],
    ['cannot be read', async () => Promise.reject(new Error('404'))],
  ])('plays the title alone from where it was once the room %s', async (_, read) => {
    const bridge = createCastBridge();
    const d = deps(bridge);
    vi.mocked(d.client.together.room).mockImplementationOnce(read);

    await applyCastCommand(together, d);

    expect(d.nav.reset).toHaveBeenCalledWith('player', {
      item: expect.objectContaining({ id: 'm1' }),
    });
    expect(bridge.takeCastSeek('m1')).toBe(30_000);
  });
});

describe('transport', () => {
  it('pause and resume respect what the player is already doing', async () => {
    const bridge = createCastBridge();
    const playing = controller({ playing: true });
    bridge.setCastTarget({ item: item('it1'), controller: playing.player });
    await applyCastCommand({ type: 'resume' }, deps(bridge));
    expect(playing.calls.togglePlay).not.toHaveBeenCalled();
    await applyCastCommand({ type: 'pause' }, deps(bridge));
    expect(playing.calls.togglePlay).toHaveBeenCalledTimes(1);

    const paused = controller({ playing: false });
    bridge.setCastTarget({ item: item('it1'), controller: paused.player });
    await applyCastCommand({ type: 'pause' }, deps(bridge));
    expect(paused.calls.togglePlay).not.toHaveBeenCalled();
    await applyCastCommand({ type: 'resume' }, deps(bridge));
    expect(paused.calls.togglePlay).toHaveBeenCalledTimes(1);
  });

  it('converts the wire milliseconds into the player seconds', async () => {
    const bridge = createCastBridge();
    const c = controller();
    bridge.setCastTarget({ item: item('it1'), controller: c.player });
    await applyCastCommand({ type: 'seek', positionMs: 90_000 }, deps(bridge));
    await applyCastCommand({ type: 'skip', deltaMs: -10_000 }, deps(bridge));
    expect(c.calls.seekTo).toHaveBeenCalledWith(90);
    expect(c.calls.skip).toHaveBeenCalledWith(-10);
  });

  it('selects tracks by the index the receiver itself advertised', async () => {
    const bridge = createCastBridge();
    const c = controller();
    bridge.setCastTarget({ item: item('it1'), controller: c.player });
    await applyCastCommand({ type: 'setAudio', index: 2 }, deps(bridge));
    await applyCastCommand({ type: 'setSubtitle', index: null }, deps(bridge));
    expect(c.calls.setAudio).toHaveBeenCalledWith(2);
    expect(c.calls.setSubtitle).toHaveBeenCalledWith(null);
  });
});

describe('skipNext / stop', () => {
  it('swaps in the next episode, keeping what is behind the player', async () => {
    const bridge = createCastBridge();
    bridge.setCastTarget({ item: item('s01e01'), controller: controller().player });
    const d = deps(bridge);
    await applyCastCommand({ type: 'skipNext' }, d);
    expect(d.nav.swap).toHaveBeenCalledWith(
      'player',
      expect.objectContaining({ item: expect.objectContaining({ id: 's01e02' }) }),
    );
  });

  it('moves everyone in the room on to the next episode', async () => {
    const bridge = createCastBridge();
    const playNext = vi.fn();
    const room = { id: RoomId.parse('room-1'), voices: true, playNext };
    bridge.setCastTarget({ item: item('s01e01'), controller: controller().player, room });
    const d = deps(bridge);

    await applyCastCommand({ type: 'skipNext' }, d);

    expect(playNext).toHaveBeenCalledOnce();
    expect(d.nav.swap).not.toHaveBeenCalled();
  });

  it('stays put in a room that has no next episode', async () => {
    const bridge = createCastBridge();
    const room = { id: RoomId.parse('room-1'), voices: true, playNext: undefined };
    bridge.setCastTarget({ item: item('film'), controller: controller().player, room });
    const d = deps(bridge);

    await applyCastCommand({ type: 'skipNext' }, d);

    expect(d.nav.swap).not.toHaveBeenCalled();
  });

  it('leaves the player alone when there is no next episode', async () => {
    const bridge = createCastBridge();
    bridge.setCastTarget({ item: item('film'), controller: controller().player });
    const d = deps(bridge);
    (d.client.playback.nextEpisode as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    await applyCastCommand({ type: 'skipNext' }, d);
    expect(d.nav.swap).not.toHaveBeenCalled();
  });

  it('stays on the current episode when the lookup fails', async () => {
    const bridge = createCastBridge();
    bridge.setCastTarget({ item: item('s01e01'), controller: controller().player });
    const d = deps(bridge);
    (d.client.playback.nextEpisode as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('offline'),
    );
    await applyCastCommand({ type: 'skipNext' }, d);
    expect(d.nav.swap).not.toHaveBeenCalled();
  });

  it('stop only leaves a player that is actually up', async () => {
    const bridge = createCastBridge();
    const idle = deps(bridge);
    await applyCastCommand({ type: 'stop' }, idle);
    expect(idle.nav.home).not.toHaveBeenCalled();

    bridge.setCastTarget({ item: item('it1'), controller: controller().player });
    const playing = deps(bridge);
    await applyCastCommand({ type: 'stop' }, playing);
    expect(playing.nav.home).toHaveBeenCalled();
  });
});

describe('with no player mounted', () => {
  it('ignores transport orders instead of failing', async () => {
    const bridge = createCastBridge();
    const d = deps(bridge);
    for (const command of [
      { type: 'pause' },
      { type: 'resume' },
      { type: 'togglePlay' },
      { type: 'seek', positionMs: 1 },
      { type: 'skip', deltaMs: 1 },
      { type: 'setAudio', index: 0 },
      { type: 'setSubtitle', index: 1 },
      { type: 'skipNext' },
    ] as const) {
      await expect(applyCastCommand(command, d)).resolves.toBeUndefined();
    }
    expect(d.nav.swap).not.toHaveBeenCalled();
  });
});
