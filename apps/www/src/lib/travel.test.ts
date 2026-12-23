// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Travel } from './travel';

const SCREEN = 800;

function reader() {
  const travel = new Travel();
  const changed = vi.fn();
  const leave = travel.follow(changed);
  const goTo = (screens: number, milliseconds: number) => {
    vi.advanceTimersByTime(milliseconds);
    vi.stubGlobal('scrollY', screens * SCREEN);
    dispatchEvent(new Event('scroll'));
    return travel.way();
  };
  return { travel, changed, leave, goTo };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('innerHeight', SCREEN);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Travel', () => {
  it('goes down until the reader turns', () => {
    const { travel, goTo } = reader();
    expect(travel.way()).toBe('down');

    expect(goTo(1, 1000)).toBe('down');
    expect(goTo(0.8, 1000)).toBe('down');
    expect(goTo(0.7, 1000)).toBe('up');
    expect(goTo(0.8, 1000)).toBe('up');
    expect(goTo(1, 1000)).toBe('down');
  });

  it('is past the page while the reader flies through it, and no longer once they slow down', () => {
    const { goTo } = reader();
    goTo(1, 1000);

    expect(goTo(1.6, 100)).toBe('past');
    expect(goTo(1.7, 100)).toBe('down');
  });

  it('is no longer past the page once the reader stopped', () => {
    const { travel, changed, goTo } = reader();
    goTo(1, 1000);
    goTo(1.6, 100);
    changed.mockClear();

    vi.advanceTimersByTime(120);

    expect(travel.way()).toBe('down');
    expect(changed).toHaveBeenCalledOnce();
  });

  it('does not take a jump to another part of the page for a flight', () => {
    const { goTo } = reader();
    goTo(1, 1000);

    expect(goTo(9, 1000)).toBe('down');
  });

  it('forgets the reader who left', () => {
    const { changed, leave, goTo } = reader();
    goTo(1, 1000);
    changed.mockClear();

    leave();
    goTo(2, 1000);

    expect(changed).not.toHaveBeenCalled();
  });
});
