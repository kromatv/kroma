// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFrameThrottle } from './frame-throttle.hook';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});

function throttle() {
  const run = vi.fn();
  const view = renderHook(({ fn }) => useFrameThrottle<string>(fn), { initialProps: { fn: run } });
  return { ...view, run, push: (value: string) => act(() => view.result.current.push(value)) };
}

const nextFrame = () => act(() => void vi.advanceTimersToNextFrame());

describe('useFrameThrottle', () => {
  it('runs the first value at once', () => {
    const { push, run } = throttle();
    push('A');
    expect(run).toHaveBeenCalledWith('A');
  });

  it('holds what comes in the same frame and runs only the latest as the next one starts', () => {
    const { push, run } = throttle();
    push('A');
    push('B');
    push('C');
    expect(run.mock.calls.flat()).toEqual(['A']);

    nextFrame();

    expect(run.mock.calls.flat()).toEqual(['A', 'C']);
  });

  it('keeps the pace while values keep coming', () => {
    const { push, run } = throttle();
    push('A');
    push('B');
    nextFrame();
    push('C');
    expect(run.mock.calls.flat()).toEqual(['A', 'B']);

    nextFrame();

    expect(run.mock.calls.flat()).toEqual(['A', 'B', 'C']);
  });

  it('runs the next value at once after a frame that held nothing', () => {
    const { push, run } = throttle();
    push('A');
    nextFrame();
    push('B');
    expect(run.mock.calls.flat()).toEqual(['A', 'B']);
  });

  it('runs a held value at once on a flush, and not again at the frame', () => {
    const { push, run, result } = throttle();
    push('A');
    push('B');
    act(() => result.current.flush());
    expect(run.mock.calls.flat()).toEqual(['A', 'B']);

    nextFrame();

    expect(run).toHaveBeenCalledTimes(2);
  });

  it('starts afresh after a flush, so the next value runs at once', () => {
    const { push, run, result } = throttle();
    push('A');
    act(() => result.current.flush());
    push('B');
    expect(run.mock.calls.flat()).toEqual(['A', 'B']);
  });

  it('hands a held value to the run it was given last', () => {
    const { push, run, rerender } = throttle();
    const next = vi.fn();
    push('A');
    push('B');
    rerender({ fn: next });

    nextFrame();

    expect(run.mock.calls.flat()).toEqual(['A']);
    expect(next).toHaveBeenCalledWith('B');
  });

  it('runs nothing once its owner unmounts', () => {
    const { push, run, unmount } = throttle();
    push('A');
    push('B');
    unmount();

    nextFrame();

    expect(run).toHaveBeenCalledTimes(1);
  });
});
