import type { ReplayReport } from '@kromatv/core';
import { replayBackoffMs } from '@kromatv/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replayer } from './replayer';

const ACCOUNT = { serverUrl: 'https://kroma.test', userId: 'usr-1' };
const TARGET = { current: async () => null, save: async () => undefined };

const kept = (count: number): ReplayReport => ({ saved: 0, dropped: 0, kept: count });

function queueKeeping(count: number) {
  return { replay: vi.fn(async () => kept(count)) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sending what the queue holds', () => {
  it('asks for the account it was made for, and no more once the server took it all', async () => {
    const queue = queueKeeping(0);

    replayer(queue, ACCOUNT, TARGET).restart();
    await vi.advanceTimersByTimeAsync(replayBackoffMs(1));

    expect(queue.replay).toHaveBeenCalledExactlyOnceWith(ACCOUNT, TARGET);
  });

  it('tries again after a pause that grows for as long as something is refused', async () => {
    const queue = queueKeeping(1);

    replayer(queue, ACCOUNT, TARGET).restart();
    await vi.advanceTimersByTimeAsync(replayBackoffMs(1));
    const afterOnePause = queue.replay.mock.calls.length;
    await vi.advanceTimersByTimeAsync(replayBackoffMs(2) - 1);
    const beforeTheSecond = queue.replay.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect([afterOnePause, beforeTheSecond, queue.replay.mock.calls.length]).toEqual([2, 2, 3]);
  });

  it('counts the pauses from the first again when it is started again', async () => {
    const queue = queueKeeping(1);
    const { restart } = replayer(queue, ACCOUNT, TARGET);
    restart();
    await vi.advanceTimersByTimeAsync(replayBackoffMs(1));

    restart();
    await vi.advanceTimersByTimeAsync(0);
    queue.replay.mockClear();
    await vi.advanceTimersByTimeAsync(replayBackoffMs(1));

    expect(queue.replay).toHaveBeenCalledOnce();
  });

  it('gives up when the queue itself cannot be read', async () => {
    const queue = { replay: vi.fn(async () => Promise.reject(new Error('disk'))) };

    replayer(queue, ACCOUNT, TARGET).restart();
    await vi.advanceTimersByTimeAsync(0);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits once, not twice, when two passes end refused', async () => {
    const { restart } = replayer(queueKeeping(1), ACCOUNT, TARGET);

    restart();
    restart();
    await vi.advanceTimersByTimeAsync(0);

    expect(vi.getTimerCount()).toBe(1);
  });

  it('leaves no pause behind once it is stopped, even in the middle of a pass', async () => {
    const { restart, stop } = replayer(queueKeeping(1), ACCOUNT, TARGET);
    restart();

    stop();
    await vi.advanceTimersByTimeAsync(0);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('forgets the pause it was in when it is stopped', async () => {
    const { restart, stop } = replayer(queueKeeping(1), ACCOUNT, TARGET);
    restart();
    await vi.advanceTimersByTimeAsync(0);

    stop();

    expect(vi.getTimerCount()).toBe(0);
  });
});
