import type { PlayerToggle } from '@kromatv/core/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TvRoomPlayer } from '#tv/features/playback/room/tv-room-player';
import type { EngineListeners } from '#tv/shared/playback/engine';
import { fakeListeners } from '#tv/shared/playback/engine.fixture';
import { StubEngine } from '#tv/shared/playback/stub-engine.fixture';

const SETTLED_MS = 1000;
const HEARD_MS = 250;
const GIVE_UP_MS = 20_000;

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
});

function opened(startSec = 30) {
  const engine = new StubEngine();
  engine.at = startSec;
  const player = new TvRoomPlayer(startSec);
  const heard: { on: EngineListeners } = { on: fakeListeners() };
  const inner = fakeListeners();
  player.open({ startSec, listeners: inner }, (listeners) => {
    heard.on = listeners;
    return engine;
  });
  const toggles: PlayerToggle[] = [];
  player.onToggle((now) => toggles.push(now));
  return { engine, player, on: heard.on, inner, toggles };
}

function ready(startSec = 30) {
  const rig = opened(startSec);
  rig.on.onReady();
  vi.advanceTimersByTime(SETTLED_MS);
  return rig;
}

const settled = async (promise: Promise<unknown>) => {
  let done = false;
  void promise.then(
    () => (done = true),
    () => (done = true),
  );
  await vi.advanceTimersByTimeAsync(0);
  return done;
};

describe('a television player whose engine is still opening', () => {
  it('is where it was opened for while the room is paused', () => {
    const { player } = opened(30);

    vi.advanceTimersByTime(5000);

    expect(player.positionMs()).toBe(30_000);
  });

  it('moves on with the room while the room plays', () => {
    const { player } = opened(30);
    vi.advanceTimersByTime(1000);
    player.play();

    vi.advanceTimersByTime(4000);

    expect(player.positionMs()).toBe(34_000);
  });

  it('leaves the engine alone until it can play', () => {
    const { engine, player, on } = opened();
    player.play();
    expect(engine.paused).toBe(true);

    on.onReady();

    expect(engine.paused).toBe(false);
  });

  it('holds an engine that starts by itself in a paused room', () => {
    const { engine, inner, on } = opened();
    vi.mocked(inner.onReady).mockImplementation(() => engine.play());

    on.onReady();

    expect(engine.paused).toBe(true);
  });

  it('is not ready to play, even once it can when it was let go', () => {
    const { player, on } = opened();
    const before = player.readiness();
    player.close();

    on.onReady();

    expect(before).toEqual({ playable: false, stalled: false });
    expect(player.readiness()).toEqual(before);
  });

  it('seeks where the paused room went once it can play', async () => {
    const { engine, player, on } = opened(30);
    const seek = player.seek(90_000);
    expect(engine.seeks).toEqual([]);
    expect(player.positionMs()).toBe(90_000);

    on.onReady();
    expect(await settled(seek)).toBe(false);
    on.onTime(90);

    expect(engine.seeks).toEqual([90]);
    expect(await settled(seek)).toBe(true);
  });

  it('stays where it opened when the room is within half a second of it', async () => {
    const { engine, player, on } = opened(30);
    const seek = player.seek(30_400);

    on.onReady();

    expect(await settled(seek)).toBe(true);
    expect(engine.seeks).toEqual([]);
  });

  it('leaves a playing room to correct it once it can play', async () => {
    const { engine, player, on } = opened(30);
    player.play();
    const seek = player.seek(90_000);

    on.onReady();

    expect(await settled(seek)).toBe(true);
    expect(engine.seeks).toEqual([]);
  });

  it('keeps the spot the room asked for through another engine', () => {
    const { player } = opened(30);
    void player.seek(90_000);

    player.open({ startSec: 30, listeners: fakeListeners() }, () => new StubEngine());

    expect(player.positionMs()).toBe(90_000);
  });

  it('waits for an engine that could not be built yet', () => {
    const player = new TvRoomPlayer(12);

    player.open({ startSec: 12, listeners: fakeListeners() }, () => null);

    expect(player.positionMs()).toBe(12_000);
    expect(player.readiness()).toEqual({ playable: false, stalled: false });
    expect(player.endMs()).toBeNull();
  });
});

describe('a television player in a room', () => {
  it('reads the engine once it can play', () => {
    const { engine, player } = ready();
    engine.at = 42;

    expect(player.positionMs()).toBe(42_000);
    expect(player.endMs()).toBe(7_200_000);
    expect(player.canChangeRate()).toBe(true);
  });

  it('plays and pauses the engine', () => {
    const { engine, player } = ready();

    player.play();
    expect(engine.paused).toBe(false);
    player.pause();

    expect(engine.paused).toBe(true);
  });

  it('passes a rate on to the engine', () => {
    const { player } = ready();

    expect(() => player.setRate(1.05)).not.toThrow();
  });

  it('lowers the film on this engine and on any that takes over', () => {
    const { engine, player } = ready();
    const next = new StubEngine();

    player.duck(0.4);
    player.open({ startSec: 0, listeners: fakeListeners() }, () => next);

    expect([engine.gain, next.gain]).toEqual([0.4, 0.4]);
  });

  it('is stalled while it buffers, and playable again once it plays', () => {
    const { player, on } = ready();
    const told = vi.fn();
    player.subscribe(told);
    expect(player.readiness()).toEqual({ playable: true, stalled: false });

    on.onWaiting();
    expect(player.readiness()).toEqual({ playable: false, stalled: true });
    on.onPlaying();

    expect(player.readiness()).toEqual({ playable: true, stalled: false });
    expect(told).toHaveBeenCalledTimes(2);
  });

  it('is neither playable nor stalled while it seeks', async () => {
    const { player, on } = ready();
    const seek = player.seek(90_000);
    on.onWaiting();
    expect(player.readiness()).toEqual({ playable: false, stalled: false });

    on.onPlaying();
    await seek;

    expect(player.readiness()).toEqual({ playable: true, stalled: false });
  });

  it('gives up on a seek that never lands after twenty seconds', async () => {
    const { player } = ready();
    const seek = player.seek(90_000);

    await vi.advanceTimersByTimeAsync(GIVE_UP_MS - 1);
    expect(await settled(seek)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(await settled(seek)).toBe(true);
  });

  it('lets go of its seeks when it closes, and opens again', async () => {
    const { player } = ready();
    const seek = player.seek(90_000);

    player.close();
    expect(await settled(seek)).toBe(true);
    player.open({ startSec: 5, listeners: fakeListeners() }, () => new StubEngine());

    expect(player.positionMs()).toBe(5000);
  });

  it('plays a rebuilt source the room plays', () => {
    const { engine, player, on } = ready();
    player.play();
    engine.paused = true;

    on.onReady();

    expect(engine.paused).toBe(false);
  });

  it('does not start a finished title over', () => {
    const { engine, player, on } = ready();
    player.play();
    engine.at = 7199;
    engine.paused = true;

    on.onReady();

    expect(engine.paused).toBe(true);
  });
});

describe('a play or pause made without the player’s controls', () => {
  it('is heard once the engine keeps to it', () => {
    const { engine, player, on, toggles } = ready();
    player.play();

    engine.paused = true;
    on.onPause();
    vi.advanceTimersByTime(HEARD_MS);

    expect(toggles).toEqual(['pause']);
  });

  it('is not heard when the room asked for it', () => {
    const { player, on, toggles } = ready();

    player.play();
    on.onPlay();
    vi.advanceTimersByTime(HEARD_MS);

    expect(toggles).toEqual([]);
  });

  it('is not heard when the room asks for the other at once', () => {
    const { engine, player, on, toggles } = ready();
    player.play();
    engine.paused = true;
    on.onPause();

    player.play();
    vi.advanceTimersByTime(HEARD_MS);

    expect(toggles).toEqual([]);
  });

  it('is undone right after a load, which the engine makes on its own', () => {
    const { engine, on, toggles } = opened();
    on.onReady();

    engine.paused = false;
    on.onPlay();
    vi.advanceTimersByTime(HEARD_MS);

    expect(engine.paused).toBe(true);
    expect(toggles).toEqual([]);
  });

  it('is not heard at the end of the title', () => {
    const { engine, player, on, toggles } = ready();
    player.play();
    engine.at = 7199;

    engine.paused = true;
    on.onPause();
    vi.advanceTimersByTime(HEARD_MS);

    expect(toggles).toEqual([]);
  });

  it('is not heard while the player seeks', () => {
    const { engine, player, on, toggles } = ready();
    player.play();
    void player.seek(90_000);

    engine.paused = true;
    on.onPause();
    vi.advanceTimersByTime(HEARD_MS);

    expect(toggles).toEqual([]);
  });

  it('is no longer told to a listener that stopped', () => {
    const { engine, player, on } = ready();
    const told = vi.fn();
    player.onToggle(told)();
    player.play();

    engine.paused = true;
    on.onPause();
    vi.advanceTimersByTime(HEARD_MS);

    expect(told).not.toHaveBeenCalled();
  });
});
