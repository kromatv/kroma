import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomClock } from './room-clock';

const OFFSET_MS = 1_000_000;

type Trip = { upMs: number; downMs: number; offsetMs?: number } | 'fails';

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function server(trips: Trip[]) {
  const queue = [...trips];
  const read = vi.fn(async () => {
    const trip = queue.shift() ?? { upMs: 5, downMs: 5 };
    if (trip === 'fails') {
      throw new Error('offline');
    }
    await later(trip.upMs);
    const serverMs = Date.now() + (trip.offsetMs ?? OFFSET_MS);
    await later(trip.downMs);
    return serverMs;
  });
  return read;
}

const even = (count: number, ms = 5, offsetMs = OFFSET_MS): Trip[] =>
  Array.from({ length: count }, () => ({ upMs: ms, downMs: ms, offsetMs }));

function started(read: () => Promise<number>) {
  const clock = new RoomClock({ readServerMs: read, now: () => Date.now() });
  clock.start();
  return clock;
}

const estimatedOffset = (clock: RoomClock) => (clock.serverNow() ?? Number.NaN) - Date.now();

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('RoomClock', () => {
  it('has no estimate before its first sync', () => {
    const clock = started(server([]));

    expect(clock.serverNow()).toBeNull();
  });

  it('keeps the sample with the shortest round trip out of eight', async () => {
    const trips: Trip[] = [
      { upMs: 120, downMs: 20 },
      { upMs: 60, downMs: 30 },
      { upMs: 4, downMs: 6 },
      ...even(5, 40),
    ];
    const clock = started(server(trips));

    await vi.advanceTimersByTimeAsync(1000);

    expect(estimatedOffset(clock)).toBe(OFFSET_MS - 1);
  });

  it('keeps the earlier of two samples with the same round trip', async () => {
    const clock = started(server([...even(1), ...even(1, 5, OFFSET_MS + 10), ...even(6, 40)]));

    await vi.advanceTimersByTimeAsync(1000);

    expect(estimatedOffset(clock)).toBe(OFFSET_MS);
  });

  it('takes eight samples in a row for one sync', async () => {
    const read = server([]);
    started(read);

    await vi.advanceTimersByTimeAsync(1000);

    expect(read).toHaveBeenCalledTimes(8);
  });

  it('skips a sample that failed', async () => {
    const clock = started(server(['fails', ...even(7)]));

    await vi.advanceTimersByTimeAsync(1000);

    expect(estimatedOffset(clock)).toBe(OFFSET_MS);
  });

  it('keeps the previous estimate through a sync with no good sample', async () => {
    const read = server([...even(8), ...Array<Trip>(8).fill('fails')]);
    const clock = started(read);
    await vi.advanceTimersByTimeAsync(1000);

    await vi.advanceTimersByTimeAsync(30_000);

    expect([read.mock.calls.length, estimatedOffset(clock)]).toEqual([16, OFFSET_MS]);
  });

  it('keeps its estimate when a new one moved by 50 ms or less', async () => {
    const clock = started(server([...even(8), ...even(8, 5, OFFSET_MS + 50)]));
    await vi.advanceTimersByTimeAsync(1000);

    await vi.advanceTimersByTimeAsync(30_000);

    expect(estimatedOffset(clock)).toBe(OFFSET_MS);
  });

  it('adopts a new estimate that moved by more than 50 ms', async () => {
    const clock = started(server([...even(8), ...even(8, 5, OFFSET_MS - 51)]));
    await vi.advanceTimersByTimeAsync(1000);

    await vi.advanceTimersByTimeAsync(30_000);

    expect(estimatedOffset(clock)).toBe(OFFSET_MS - 51);
  });

  it('syncs again every 30 seconds', async () => {
    const read = server([]);
    started(read);

    await vi.advanceTimersByTimeAsync(61_000);

    expect(read).toHaveBeenCalledTimes(24);
  });

  it('syncs again when the app comes back to the foreground', async () => {
    const read = server([]);
    const clock = started(read);
    await vi.advanceTimersByTimeAsync(1000);

    clock.foreground();
    await vi.advanceTimersByTimeAsync(1000);

    expect(read).toHaveBeenCalledTimes(16);
  });

  it('does not start a second sync while one runs', async () => {
    const read = server([]);
    const clock = started(read);

    clock.foreground();
    await vi.advanceTimersByTimeAsync(1000);

    expect(read).toHaveBeenCalledTimes(8);
  });

  it('stops syncing once stopped', async () => {
    const read = server([]);
    const clock = started(read);
    await vi.advanceTimersByTimeAsync(1000);

    clock.stop();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(read).toHaveBeenCalledTimes(8);
  });

  it('reads the monotonic clock and the timers of the platform by default', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    const clock = new RoomClock({ readServerMs: server([]) });
    clock.start();

    await vi.advanceTimersByTimeAsync(1000);

    expect(estimatedOffset(clock)).toBe(OFFSET_MS);
  });
});
