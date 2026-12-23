import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { everyFrame } from './every-frame';

let next: FrameRequestCallback | undefined;

const showAt = (...times: number[]) => {
  for (const time of times) {
    next?.(time);
  }
};

beforeEach(() => {
  vi.stubGlobal('performance', { now: () => 100 });
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    next = frame;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = undefined;
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('everyFrame', () => {
  it('calls back with the time since the last picture', () => {
    const onFrame = vi.fn();
    everyFrame(onFrame);

    showAt(116, 133, 166);

    expect(onFrame.mock.calls).toEqual([[16], [17], [33]]);
  });

  it('draws every second picture of a screen that shows more than a hundred a second', () => {
    const onFrame = vi.fn();
    everyFrame(onFrame);

    showAt(108, 116, 124, 132, 142);

    expect(onFrame.mock.calls).toEqual([[16], [16], [10]]);
  });

  it('stops', () => {
    const stop = everyFrame(vi.fn());

    stop();

    expect(next).toBeUndefined();
  });
});
