import { describe, expect, it } from 'vitest';
import { shareRatio, traceRange, waitingIn } from './queue-figures';
import type { SpeedSample } from './schemas';

function peersOf(...counts: number[]): SpeedSample[] {
  return counts.map((peers, atMs) => ({ atMs, peers, downBps: 999, upBps: 999, active: 999 }));
}

describe('the range of a trace', () => {
  it('leaves room above the peak and a strip under zero', () => {
    const { min, max } = traceRange(peersOf(20, 100, 40), 'peers', 4);

    expect(max).toBeCloseTo(115);
    expect(min).toBeCloseTo(-23);
  });

  it.each([
    ['no sample', []],
    ['a peak too small to matter', [1, 2]],
  ])('falls back on the quiet ceiling with %s', (_case, counts) => {
    expect(traceRange(peersOf(...counts), 'peers', 10)).toEqual({ min: -2, max: 10 });
  });
});

describe('the share ratio', () => {
  it('is what was uploaded over what was downloaded', () => {
    expect(shareRatio({ totalUploadedBytes: 1, totalDownloadedBytes: 3 })).toBe('0.33');
    expect(shareRatio({ totalUploadedBytes: 2, totalDownloadedBytes: 1 })).toBe('2.00');
  });

  it('is unknown while nothing was downloaded', () => {
    expect(shareRatio({ totalUploadedBytes: 5, totalDownloadedBytes: 0 })).toBeNull();
  });
});

describe('what waits', () => {
  it.each([
    [{ queued: 2, paused: 3, downloading: 9 }, 5],
    [{ paused: 3 }, 3],
    [{ queued: 2 }, 2],
    [{}, 0],
  ])('counts %j as %i', (byStatus, count) => {
    expect(waitingIn(byStatus)).toBe(count);
  });
});
