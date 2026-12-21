import type { RoomPhase } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coordinated,
  FakePlayer,
  onAnotherTitle,
  playingFromZero,
  room,
  serverNow,
  settle,
  startingIn,
} from './together.fixture';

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
    const { player } = startingIn(400);

    await vi.advanceTimersByTimeAsync(399);

    expect([player.seeks, player.playing]).toEqual([[5000], false]);
  });

  it('holds a start set 1 ms ahead until that instant', async () => {
    const { player } = startingIn(1);

    await settle();

    expect([player.seeks, player.playing]).toEqual([[5000], false]);
  });

  it('starts playing on the instant a start was set for', async () => {
    const { player } = startingIn(400);

    await vi.advanceTimersByTimeAsync(400);

    expect([player.playing, player.positionMs()]).toEqual([true, 5000]);
  });

  it('plays a playing room at once while the clock has no estimate', async () => {
    const { player } = coordinated(playingFromZero(), new FakePlayer(), { serverNow: () => null });

    await settle();

    expect(player.playing).toBe(true);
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

  it('follows a room with the seq it holds', async () => {
    const { coordinator, player } = coordinated(room({ phase: 'paused', seq: 5 }));

    coordinator.update({ ...playingFromZero(), seq: 5 });
    await settle();

    expect(player.playing).toBe(true);
  });
});

const minuteIn = () => room({ anchor: { positionMs: 60_000, atServerMs: serverNow() } });

const movedOn = () => onAnotherTitle(room({ phase: 'starting', seq: 2 }));

describe('PlaybackCoordinator and a room that moved on', () => {
  it('pauses its player where it is when the room moved on to another title', async () => {
    const { coordinator, player } = coordinated(minuteIn());
    await settle();

    coordinator.update(movedOn());
    await settle();

    expect([player.playing, player.seeks]).toEqual([false, [60_000]]);
  });

  it('reports nothing for the room on the other title', async () => {
    const { coordinator, reports } = coordinated(minuteIn());

    coordinator.update(movedOn());
    await vi.advanceTimersByTimeAsync(30_000);

    expect(reports.map(({ seq }) => seq)).not.toContain(2);
  });

  it('lets go of a command answered with the room on another title', async () => {
    const { coordinator, player, reports, answer } = coordinated(minuteIn());
    await settle();

    coordinator.pause();
    answer(movedOn());
    await vi.advanceTimersByTimeAsync(30_000);

    expect([player.seeks, reports.map(({ seq }) => seq)]).toEqual([[60_000], [1, 1]]);
  });
});
