// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measureOnScroll } from '#web/features/catalog/measure-on-scroll';

const measure = vi.fn<() => void>();

const scroll = () => window.dispatchEvent(new Event('scroll'));
const resize = () => window.dispatchEvent(new Event('resize'));

let stop: () => void = () => undefined;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  stop();
  measure.mockReset();
  vi.useRealTimers();
});

describe('measureOnScroll', () => {
  it('measures at once', () => {
    stop = measureOnScroll(measure);

    expect(measure).toHaveBeenCalledTimes(1);
  });

  it('measures once a frame, however often the window scrolls in it', () => {
    stop = measureOnScroll(measure);

    scroll();
    scroll();
    vi.advanceTimersToNextFrame();
    const afterOneFrame = measure.mock.calls.length;
    scroll();
    vi.advanceTimersToNextFrame();

    expect([afterOneFrame, measure.mock.calls.length]).toEqual([2, 3]);
  });

  it('follows a resize only when it is asked to', () => {
    measureOnScroll(measure)();
    stop = measureOnScroll(measure, ['resize']);

    scroll();
    vi.advanceTimersToNextFrame();
    const afterScroll = measure.mock.calls.length;
    resize();
    vi.advanceTimersToNextFrame();

    expect([afterScroll, measure.mock.calls.length]).toEqual([2, 3]);
  });

  it('measures no more once stopped, not even for the frame it had asked for', () => {
    stop = measureOnScroll(measure);

    scroll();
    stop();
    scroll();
    vi.advanceTimersToNextFrame();

    expect(measure).toHaveBeenCalledTimes(1);
  });

  it('does not hold the scroll back', () => {
    const listen = vi.spyOn(window, 'addEventListener');

    stop = measureOnScroll(measure);

    expect(listen).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true });
  });
});
