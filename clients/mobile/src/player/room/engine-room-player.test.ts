import type { PlayerToggle } from '@kromatv/core/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EngineRoomPlayer, type RoomEngine } from '#mobile/player/room/engine-room-player';

function engine(over: Partial<RoomEngine> = {}): RoomEngine {
  return {
    cur: 30,
    dur: 100,
    ready: true,
    waiting: false,
    playing: false,
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    positionSec: () => 30.25,
    player: { playing: false, pause: vi.fn(), playbackRate: 1, preservesPitch: false, volume: 1 },
    ...over,
  };
}

function driven(first: RoomEngine = engine()) {
  const room = new EngineRoomPlayer();
  room.drive(first);
  const settled = vi.fn();
  const toggles: PlayerToggle[] = [];
  room.onToggle((now) => toggles.push(now));
  return { room, first, settled, toggles };
}

function seeking(target = 62_000) {
  const opened = driven();
  void opened.room.seek(target).then(opened.settled);
  return opened;
}

const gone = () => {
  throw new Error('released');
};

const flushed = () => Promise.resolve().then(() => undefined);

function playingAsAsked(over: Partial<RoomEngine> = {}) {
  const opened = driven();
  opened.room.play();
  opened.room.drive(engine({ playing: true, ...over }));
  return opened;
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('where a room reads the phone player', () => {
  it('reads where the native player is once the engine can play', () => {
    const { room } = driven();

    expect(room.positionMs()).toBe(30_250);
  });

  it('reads where the engine opens while it loads', () => {
    const { room } = driven(engine({ ready: false, cur: 42 }));

    expect(room.positionMs()).toBe(42_000);
  });

  it('reads the top of the title before an engine is driven', () => {
    expect(new EngineRoomPlayer().positionMs()).toBe(0);
  });
});

describe('a room playing and pausing the phone player', () => {
  it('asks a player the phone took back whether the engine plays, and pauses nothing', () => {
    const first = engine({ playing: true, player: { ...engine().player, pause: gone } });
    Object.defineProperty(first.player, 'playing', { get: gone });
    const { room } = driven(first);

    room.play();

    expect(first.togglePlay).not.toHaveBeenCalled();
    expect(() => room.pause()).not.toThrow();
  });

  it.each([
    ['starts an engine that is not playing', false, 1],
    ['leaves an engine that already plays alone', true, 0],
  ])('%s', (_, playing, presses) => {
    const { room, first } = driven(engine({ player: { ...engine().player, playing } }));

    room.play();

    expect(first.togglePlay).toHaveBeenCalledTimes(presses);
  });

  it('pauses the native player, even while it waits to play', () => {
    const { room, first } = driven(engine({ waiting: true }));

    room.pause();

    expect(first.player.pause).toHaveBeenCalledOnce();
  });

  it('pauses an engine handed over after the room asked it to pause', () => {
    const room = new EngineRoomPlayer();
    room.pause();
    room.drive(engine({ ready: false }));
    const loaded = engine();

    room.drive(loaded);

    expect(loaded.player.pause).toHaveBeenCalledOnce();
  });

  it('pauses again what the engine starts on its own once a load is ready', () => {
    const { room } = driven();
    room.pause();
    room.drive(engine({ ready: false }));
    const loaded = engine();

    room.drive(loaded);

    expect(loaded.player.pause).toHaveBeenCalledOnce();
  });

  it('starts again what a load stopped once it is ready, while the room plays', () => {
    const { room } = driven();
    room.play();
    room.drive(engine({ ready: false }));
    const loaded = engine();

    room.drive(loaded);

    expect(loaded.togglePlay).toHaveBeenCalledOnce();
  });

  it('changes the speed keeping the pitch', () => {
    const { room, first } = driven();

    room.setRate(1.03);

    expect(first.player).toMatchObject({ playbackRate: 1.03, preservesPitch: true });
  });

  it('changes no speed before an engine is driven', () => {
    const room = new EngineRoomPlayer();

    expect(() => room.setRate(1.03)).not.toThrow();
  });

  it('can change the speed', () => {
    expect(new EngineRoomPlayer().canChangeRate()).toBe(true);
  });

  it('knows where the title ends in milliseconds once the engine does', () => {
    const { room } = driven();
    const unknown = new EngineRoomPlayer();
    const loading = new EngineRoomPlayer();
    loading.drive(engine({ dur: 0 }));

    expect([unknown.endMs(), loading.endMs(), room.endMs()]).toEqual([null, null, 100_000]);
  });
});

describe('a room seeking the phone player', () => {
  it('seeks the engine in seconds', () => {
    const { first } = seeking(62_000);

    expect(first.seekTo).toHaveBeenCalledWith(62);
  });

  it.each([
    ['settles once the engine can play at the target', { cur: 62 }, 1],
    ['settles once the engine can play half a second from the target', { cur: 61.5 }, 1],
    ['waits while the engine still waits at the target', { cur: 62, waiting: true }, 0],
    ['waits while the engine still plays where it was', { cur: 30.5 }, 0],
  ])('%s', async (_, now, times) => {
    const { room, settled } = seeking(62_000);

    room.drive(engine(now));
    await flushed();

    expect(settled).toHaveBeenCalledTimes(times);
  });

  it('settles once a reload can play, wherever its anchor starts', async () => {
    const { room, settled } = seeking(62_000);
    room.drive(engine({ ready: false, waiting: true }));

    room.drive(engine({ cur: 58 }));
    await flushed();

    expect(settled).toHaveBeenCalledOnce();
  });

  it.each([
    ['after twenty seconds at the latest', () => void vi.advanceTimersByTime(20_000)],
    ['once a later seek starts', (room: EngineRoomPlayer) => void room.seek(90_000)],
  ])('settles %s', async (_, happen) => {
    const { room, settled } = seeking(62_000);

    happen(room);
    await flushed();

    expect(settled).toHaveBeenCalledOnce();
  });

  it('settles at once with no engine to seek', async () => {
    const settled = vi.fn();

    await new EngineRoomPlayer().seek(62_000).then(settled);

    expect(settled).toHaveBeenCalledOnce();
  });
});

describe('how ready the phone player tells the room it is', () => {
  it.each([
    [
      'neither playable nor stalled while it loads',
      { ready: false, waiting: true },
      [false, false],
    ],
    ['playable once the engine can play', {}, [true, false]],
    ['stalled once the engine runs out of data', { waiting: true }, [false, true]],
  ])('is %s', (_, now, [playable, stalled]) => {
    const { room } = driven(engine(now));

    expect(room.readiness()).toEqual({ playable, stalled });
  });

  it('is not stalled while a seek of the room lands', () => {
    const { room } = seeking();

    room.drive(engine({ cur: 62, waiting: true }));

    expect(room.readiness()).toEqual({ playable: false, stalled: false });
  });

  it.each([
    ['says so when it changes', { waiting: true }, 1],
    ['says nothing when it stays the same', { cur: 31 }, 0],
  ])('%s', (_, now, times) => {
    const { room } = driven();
    const heard = vi.fn();
    room.subscribe(heard);

    room.drive(engine(now));

    expect(heard).toHaveBeenCalledTimes(times);
  });
});

describe('a play or pause made outside the player in a room', () => {
  it.each<[string, Partial<RoomEngine>, PlayerToggle[]]>([
    ['told when the person pauses from outside', {}, ['pause']],
    ['told when a title whose length is not known is paused', { dur: 0 }, ['pause']],
    ['not told when the stream runs out of data', { waiting: true }, []],
    ['not told in the last two seconds of the title', { cur: 98 }, []],
  ])('is %s', (_, now, heard) => {
    const { room, toggles } = playingAsAsked({ ...now, waiting: false });

    room.drive(engine(now));

    expect(toggles).toEqual(heard);
  });

  it('is told when the person plays from outside', () => {
    const { room, toggles } = driven();
    room.pause();
    room.drive(engine());

    room.drive(engine({ playing: true }));

    expect(toggles).toEqual(['play']);
  });

  it('is not told for what the room asked', () => {
    const { room, toggles } = playingAsAsked();
    room.pause();

    room.drive(engine());

    expect(toggles).toEqual([]);
  });

  it('is not told before the room asked anything', () => {
    const { room, toggles } = driven();

    room.drive(engine({ playing: true }));

    expect(toggles).toEqual([]);
  });

  it.each<[string, number, PlayerToggle[]]>([
    ['not told while a load settles', 0, []],
    ['told again once a load has settled', 1000, ['play']],
  ])('is %s', (_, settledMs, heard) => {
    const { room, toggles } = driven();
    room.pause();
    room.drive(engine({ ready: false }));
    room.drive(engine());
    vi.advanceTimersByTime(settledMs);

    room.drive(engine({ playing: true }));

    expect(toggles).toEqual(heard);
  });

  it('is not told while a seek of the room lands', () => {
    const { room, toggles } = playingAsAsked();
    void room.seek(62_000);

    room.drive(engine({ cur: 30.5 }));

    expect(toggles).toEqual([]);
  });

  it('is not told once the listener stopped', () => {
    const room = new EngineRoomPlayer();
    room.drive(engine());
    room.play();
    room.drive(engine({ playing: true }));
    const toggles: PlayerToggle[] = [];
    room.onToggle((now) => toggles.push(now))();

    room.drive(engine());

    expect(toggles).toEqual([]);
  });
});

describe('the film while someone talks in the room', () => {
  it('plays at the gain the room asks', () => {
    const { room, first } = driven();

    room.duck(0.4);

    expect(first.player.volume).toBe(0.4);
  });

  it('keeps that gain on a new engine that takes over', () => {
    const { room } = driven();
    room.duck(0.4);
    const next = engine();

    room.drive(next);

    expect(next.player.volume).toBe(0.4);
  });

  it('leaves the volume of a player it already drives alone', () => {
    const { room, first } = driven();
    first.player.volume = 0.7;

    room.drive({ ...first, cur: 31 });

    expect(first.player.volume).toBe(0.7);
  });

  it('plays at full volume again once the talking stops', () => {
    const { room, first } = driven();
    room.duck(0.4);

    room.duck(1);

    expect(first.player.volume).toBe(1);
  });

  it('waits for an engine to play at that gain', () => {
    const room = new EngineRoomPlayer();
    room.duck(0.4);
    const first = engine();

    room.drive(first);

    expect(first.player.volume).toBe(0.4);
  });
});
