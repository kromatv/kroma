import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coordinated,
  FakePlayer,
  playingFromZero,
  room,
  serverNow,
  settle,
  startingIn,
} from './together.fixture';

const driftMs = (player: FakePlayer) => player.positionMs() - Date.now();

function seekOnly() {
  const player = new FakePlayer();
  player.changesRate = false;
  return player;
}

async function slowedDown() {
  const coordination = coordinated(playingFromZero());
  await settle();
  coordination.player.skew(300);
  await vi.advanceTimersByTimeAsync(250);
  return coordination;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PlaybackCoordinator correcting drift', () => {
  it('brings a player 300 ms ahead back by rate alone, within 5%, to under 20 ms', async () => {
    const { player } = coordinated(playingFromZero());
    await settle();
    player.skew(300);

    await vi.advanceTimersByTimeAsync(30_000);

    expect(player.seeks).toEqual([]);
    expect([Math.min(...player.rates), player.rate]).toEqual([0.95, 1]);
    expect(Math.abs(driftMs(player))).toBeLessThan(20);
  });

  it('seeks a player 2 s behind to where the room is once its seek is done', async () => {
    const player = new FakePlayer();
    player.seekMs = 400;
    coordinated(room({ anchor: { positionMs: 60_000, atServerMs: serverNow() } }), player);
    await vi.advanceTimersByTimeAsync(10_000);
    player.skew(-2000);

    await vi.advanceTimersByTimeAsync(650);

    expect([player.seeks.length, driftMs(player) - 60_000]).toEqual([2, 0]);
  });

  it('tolerates 500 ms on a player that can only seek', async () => {
    const player = seekOnly();
    coordinated(playingFromZero(), player);
    await settle();
    player.skew(-500);

    await vi.advanceTimersByTimeAsync(5000);

    expect(player.seeks).toEqual([]);
  });

  it('does not seek a player that can only seek again within 10 s', async () => {
    const player = seekOnly();
    coordinated(playingFromZero(), player);
    await settle();
    player.skew(-600);
    await vi.advanceTimersByTimeAsync(1000);
    player.skew(-600);

    await vi.advanceTimersByTimeAsync(9000);

    expect(player.seeks).toHaveLength(1);
  });

  it('seeks a player that can only seek again once 10 s have passed', async () => {
    const player = seekOnly();
    coordinated(playingFromZero(), player);
    await settle();
    player.skew(-600);
    await vi.advanceTimersByTimeAsync(1000);
    player.skew(-600);

    await vi.advanceTimersByTimeAsync(9250);

    expect(player.seeks).toHaveLength(2);
  });

  it('leaves the player alone while away and puts it back on the room on return', async () => {
    const { coordinator, player } = coordinated(playingFromZero());
    await settle();
    coordinator.background();
    player.skew(5000);
    await vi.advanceTimersByTimeAsync(1000);

    coordinator.foreground();
    await settle();

    expect([player.seeks, Math.abs(driftMs(player))]).toEqual([[1000], 0]);
  });

  it('stops correcting once stopped, and plays on at rate 1', async () => {
    const { coordinator, player } = coordinated(playingFromZero());
    await settle();
    player.skew(300);
    await vi.advanceTimersByTimeAsync(250);

    coordinator.stop();
    player.skew(5000);
    await vi.advanceTimersByTimeAsync(20_000);

    expect([player.rates, player.seeks]).toEqual([[0.95, 1], []]);
  });

  it('leaves a player alone until a start set ahead', async () => {
    const { player } = startingIn(1000);
    await settle();
    player.skew(300);

    await vi.advanceTimersByTimeAsync(999);

    expect(player.rates).toEqual([]);
  });

  it('corrects a player on the instant a start was set for', async () => {
    const { player } = startingIn(400);
    await settle();
    player.skew(300);

    await vi.advanceTimersByTimeAsync(400);

    expect(player.rates).toEqual([0.95]);
  });

  it('seeks at rate 1 a player it was slowing down', async () => {
    const { player } = await slowedDown();
    player.skew(2000);

    await vi.advanceTimersByTimeAsync(250);

    expect(player.rates).toEqual([0.95, 1]);
  });

  it('holds a player it was slowing down at rate 1 when the room pauses', async () => {
    const { coordinator, player } = await slowedDown();

    coordinator.update(room({ phase: 'paused', seq: 2 }));

    expect(player.rates).toEqual([0.95, 1]);
  });
});
