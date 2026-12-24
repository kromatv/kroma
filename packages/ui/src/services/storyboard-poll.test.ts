import type { StoryboardManifest } from '@kromatv/client/media';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lazySheetWait, StoryboardPoll } from './storyboard-poll';

type Answer = StoryboardManifest | 'pending' | null;

const manifest: StoryboardManifest = {
  url: '/art/sheet.jpg',
  interval: 10,
  tileW: 160,
  tileH: 90,
  cols: 5,
  rows: 2,
  count: 10,
  duration: 100,
};

function pollOf(...answers: Answer[]) {
  const load = vi.fn<() => Promise<Answer>>(() => Promise.resolve('pending'));
  for (const answer of answers) {
    load.mockResolvedValueOnce(answer);
  }
  const onSheet = vi.fn();
  const waitAfter = vi.fn<(pending: number) => number | null>(() => 1000);
  return { poll: new StoryboardPoll({ load, onSheet, waitAfter }), load, onSheet, waitAfter };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('lazySheetWait', () => {
  it.each([
    [1, 1500],
    [40, 1500],
    [41, 15_000],
    [280, 15_000],
    [281, null],
  ])('after %s pending answers waits %s', (pending, wait) => {
    expect(lazySheetWait(pending)).toBe(wait);
  });
});

describe('StoryboardPoll', () => {
  it('asks again while the sheet is being built, and hands it over once', async () => {
    const { poll, load, onSheet, waitAfter } = pollOf('pending', 'pending', manifest);

    poll.start();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(load).toHaveBeenCalledTimes(3);
    expect(waitAfter.mock.calls).toEqual([[1], [2]]);
    expect(onSheet).toHaveBeenCalledExactlyOnceWith(manifest);
  });

  it('stops asking when there is no wait left', async () => {
    const { poll, load, waitAfter } = pollOf('pending');
    waitAfter.mockReturnValue(null);

    poll.start();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('gives up on a title that has no sheet, and on a request that failed', async () => {
    const none = pollOf(null);
    const failed = pollOf();
    failed.load.mockRejectedValueOnce(new Error('offline'));

    none.poll.start();
    failed.poll.start();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(none.load).toHaveBeenCalledTimes(1);
    expect(none.onSheet).not.toHaveBeenCalled();
    expect(failed.load).toHaveBeenCalledTimes(1);
  });

  it('asks at once when it is started again, in place of the wait it was in', async () => {
    const { poll, load, waitAfter } = pollOf();
    poll.start();
    await vi.advanceTimersByTimeAsync(1500);

    poll.start();
    await vi.advanceTimersByTimeAsync(999);

    expect(load).toHaveBeenCalledTimes(3);
    expect(waitAfter.mock.calls).toEqual([[1], [2], [1]]);
  });

  it('asks for nothing more once it has the sheet', async () => {
    const { poll, load } = pollOf(manifest);
    poll.start();
    await vi.advanceTimersByTimeAsync(0);

    poll.start();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('drops an answer that comes after it was stopped, and the wait it was in', async () => {
    const answered = pollOf(manifest);
    const waiting = pollOf('pending');
    waiting.poll.start();
    await vi.advanceTimersByTimeAsync(0);

    answered.poll.start();
    answered.poll.stop();
    waiting.poll.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(answered.onSheet).not.toHaveBeenCalled();
    expect(waiting.load).toHaveBeenCalledTimes(1);
  });
});
