import type { RoomPhase } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coordinated,
  FakePlayer,
  playingFromZero,
  room,
  serverNow,
  settle,
} from './together.fixture';

const driftMs = (player: FakePlayer) => player.positionMs() - Date.now();

function seekOnly() {
  const player = new FakePlayer();
  player.changesRate = false;
  return player;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PlaybackCoordinator placing the player', () => {
  it('plays a room that already plays from where it is now', async () => {
    const { player } = coordinated(
      room({ anchor: { positionMs: 60_000, atServerMs: serverNow() - 10_000 } }),
    );

    await settle();

    expect([player.seeks, player.playing]).toEqual([[70_000], true]);
  });

  it('holds a start set ahead paused on its anchor', async () => {
    const { player } = coordinated(
      room({ anchor: { positionMs: 5000, atServerMs: serverNow() + 400 } }),
    );

    await vi.advanceTimersByTimeAsync(399);

    expect([player.seeks, player.playing]).toEqual([[5000], false]);
  });

  it('starts playing on the instant a start was set for', async () => {
    const { player } = coordinated(
      room({ anchor: { positionMs: 5000, atServerMs: serverNow() + 400 } }),
    );

    await vi.advanceTimersByTimeAsync(400);

    expect([player.playing, player.positionMs()]).toEqual([true, 5000]);
  });

  it.each<RoomPhase>(['paused', 'waiting', 'starting'])(
    'holds the player paused on the anchor while the room is %s',
    async (phase) => {
      const player = new FakePlayer();
      player.play();

      coordinated(room({ phase, anchor: { positionMs: 60_000, atServerMs: 0 } }), player);
      await settle();

      expect([player.seeks, player.playing]).toEqual([[60_000], false]);
    },
  );

  it('leaves a held player within 50 ms of the anchor where it is', async () => {
    const player = new FakePlayer();
    player.skew(60_050);

    coordinated(room({ phase: 'paused', anchor: { positionMs: 60_000, atServerMs: 0 } }), player);
    await settle();

    expect(player.seeks).toEqual([]);
  });

  it('stops the player when the room ended', async () => {
    const player = new FakePlayer();
    player.play();

    coordinated(room({ phase: 'ended' }), player);
    await vi.advanceTimersByTimeAsync(1000);

    expect([player.seeks, player.playing]).toEqual([[], false]);
  });

  it('ignores a room older than the one it holds', async () => {
    const { coordinator, player } = coordinated(room({ phase: 'paused', seq: 5 }));

    coordinator.update(playingFromZero());
    await settle();

    expect(player.playing).toBe(false);
  });

  it('follows a newer room', async () => {
    const { coordinator, player } = coordinated(room({ phase: 'paused', seq: 5 }));

    coordinator.update({ ...playingFromZero(), seq: 6 });
    await settle();

    expect(player.playing).toBe(true);
  });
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
});
