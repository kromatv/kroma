import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coordinated,
  FakePlayer,
  playingFromZero,
  room,
  serverNow,
  settle,
} from './together.fixture';

const ENDS_AT_MS = 12_000;

function ending() {
  const player = new FakePlayer();
  player.endsAtMs = ENDS_AT_MS;
  return player;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PlaybackCoordinator at the end of the title', () => {
  it('leaves a player at its end alone while the room plays on past it', async () => {
    const { coordinator, player, reports } = coordinated(playingFromZero(), ending());
    await settle();
    coordinator.ready();
    const before = reports.length;

    await vi.advanceTimersByTimeAsync(30_000);

    expect(player.positionMs()).toBe(ENDS_AT_MS);
    expect(player.seeks).toEqual([]);
    expect(player.rate).toBe(1);
    expect(reports.slice(before).map((report) => report.state)).not.toContain('loading');
  });

  it('seeks a player far behind no further than its end', async () => {
    const past = room({ anchor: { positionMs: 30_000, atServerMs: serverNow() } });
    const { player } = coordinated(past, ending());

    await vi.advanceTimersByTimeAsync(5000);

    expect(player.seeks).toEqual([ENDS_AT_MS]);
  });

  it('keeps a player that does not know its end in step past it', async () => {
    const player = new FakePlayer();
    coordinated(room({ anchor: { positionMs: 30_000, atServerMs: serverNow() } }), player);

    await vi.advanceTimersByTimeAsync(1000);

    expect(player.seeks[0]).toBeGreaterThan(ENDS_AT_MS);
  });
});
