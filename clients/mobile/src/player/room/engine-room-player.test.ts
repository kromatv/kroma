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

  it('starts an engine that is not playing', () => {
    const { room, first } = driven();

    room.play();

    expect(first.togglePlay).toHaveBeenCalledOnce();
  });

  it('leaves an engine that already plays alone', () => {
    const first = engine({ player: { ...engine().player, playing: true } });
    const { room } = driven(first);

    room.play();

    expect(first.togglePlay).not.toHaveBeenCalled();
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

  it('settles once the engine can play at the target', async () => {
    const { room, settled } = seeking(62_000);

    room.drive(engine({ cur: 62 }));
    await flushed();

    expect(settled).toHaveBeenCalledOnce();
  });

  it('settles once the engine can play half a second from the target', async () => {
    const { room, settled } = seeking(62_000);

    room.drive(engine({ cur: 61.5 }));
    await flushed();

    expect(settled).toHaveBeenCalledOnce();
  });

  it('waits while the engine still waits at the target', async () => {
    const { room, settled } = seeking(62_000);

    room.drive(engine({ cur: 62, waiting: true }));
    await flushed();

    expect(settled).not.toHaveBeenCalled();
  });

  it('waits while the engine still plays where it was', async () => {
    const { room, settled } = seeking(62_000);

    room.drive(engine({ cur: 30.5 }));
    await flushed();

    expect(settled).not.toHaveBeenCalled();
  });

  it('settles once a reload can play, wherever its anchor starts', async () => {
    const { room, settled } = seeking(62_000);
    room.drive(engine({ ready: false, waiting: true }));

    room.drive(engine({ cur: 58 }));
    await flushed();

    expect(settled).toHaveBeenCalledOnce();
  });

  it('settles after twenty seconds at the latest', async () => {
    const { settled } = seeking(62_000);

    vi.advanceTimersByTime(20_000);
    await flushed();

    expect(settled).toHaveBeenCalledOnce();
  });

  it('settles an earlier seek once a later one starts', async () => {
    const { room, settled } = seeking(62_000);

    void room.seek(90_000);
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
  it('is neither playable nor stalled while it loads', () => {
    const { room } = driven(engine({ ready: false, waiting: true }));

    expect(room.readiness()).toEqual({ playable: false, stalled: false });
  });

  it('is playable once the engine can play', () => {
    const { room } = driven();

    expect(room.readiness()).toEqual({ playable: true, stalled: false });
  });

  it('is stalled once the engine runs out of data', () => {
    const { room } = driven(engine({ waiting: true }));

    expect(room.readiness()).toEqual({ playable: false, stalled: true });
  });

  it('is not stalled while a seek of the room lands', () => {
    const { room } = seeking();

    room.drive(engine({ cur: 62, waiting: true }));

    expect(room.readiness()).toEqual({ playable: false, stalled: false });
  });

  it('says so when it changes', () => {
    const { room } = driven();
    const heard = vi.fn();
    room.subscribe(heard);

    room.drive(engine({ waiting: true }));

    expect(heard).toHaveBeenCalledOnce();
  });

  it('says nothing when it stays the same', () => {
    const { room } = driven();
    const heard = vi.fn();
    room.subscribe(heard);

    room.drive(engine({ cur: 31 }));

    expect(heard).not.toHaveBeenCalled();
  });
});

describe('a play or pause made outside the player in a room', () => {
  it('is told when the person pauses from outside', () => {
    const { room, toggles } = playingAsAsked();

    room.drive(engine());

    expect(toggles).toEqual(['pause']);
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

  it('is not told when the stream runs out of data', () => {
    const { room, toggles } = playingAsAsked();

    room.drive(engine({ waiting: true }));

    expect(toggles).toEqual([]);
  });

  it('is not told while a load settles', () => {
    const { room, toggles } = driven();
    room.pause();
    room.drive(engine({ ready: false }));
    room.drive(engine());

    room.drive(engine({ playing: true }));

    expect(toggles).toEqual([]);
  });

  it('is told again once a load has settled', () => {
    const { room, toggles } = driven();
    room.pause();
    room.drive(engine({ ready: false }));
    room.drive(engine());
    vi.advanceTimersByTime(1000);

    room.drive(engine({ playing: true }));

    expect(toggles).toEqual(['play']);
  });

  it('is not told in the last two seconds of the title', () => {
    const { room, toggles } = playingAsAsked({ cur: 97 });

    room.drive(engine({ cur: 98 }));

    expect(toggles).toEqual([]);
  });

  it('is told when the person pauses a title whose length is not known', () => {
    const { room, toggles } = playingAsAsked({ dur: 0 });

    room.drive(engine({ dur: 0 }));

    expect(toggles).toEqual(['pause']);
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
