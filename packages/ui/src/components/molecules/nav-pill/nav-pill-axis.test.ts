// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { axisOf, measureStart, nearestTarget, slideConfig, slideTarget } from './nav-pill-axis';
import type { LensRect, SlideTarget } from './nav-pill-context';

function targets(rects: Record<string, LensRect | null>): Map<string, SlideTarget> {
  return new Map(
    Object.entries(rects).map(([id, rect]) => [
      id,
      { label: id, rect: () => rect, select: () => {} },
    ]),
  );
}

const ROW = targets({
  home: { x: 6, y: 6, width: 44, height: 44 },
  search: { x: 50, y: 6, width: 44, height: 44 },
});

const COLUMN = targets({
  home: { x: 6, y: 6, width: 44, height: 44 },
  search: { x: 6, y: 50, width: 44, height: 44 },
  unmeasured: null,
});

describe('a capsule laid out in a row', () => {
  const axis = axisOf();

  it('slides along x once a finger travels further sideways than the slop and than up or down', () => {
    expect(axis.claims({ dx: 12, dy: 4, moveX: 0, moveY: 0 })).toBe(true);
    expect(axis.claims({ dx: 6, dy: 0, moveX: 0, moveY: 0 })).toBe(false);
    expect(axis.claims({ dx: 12, dy: 20, moveX: 0, moveY: 0 })).toBe(false);
  });

  it('measures the finger from the left edge and lands on the nearest item across', () => {
    const at =
      axis.along({ dx: 0, dy: 0, moveX: 180, moveY: 999 }) - axis.start({ left: 100, top: 0 });

    expect(nearestTarget(ROW, at, axis)).toBe('search');
  });
});

describe('a capsule laid out in a column', () => {
  const axis = axisOf('vertical');

  it('stacks its items and lets the lens move in both directions', () => {
    expect({ row: axis.row, slideX: axis.slideX }).toEqual({ row: false, slideX: false });
  });

  it('slides along y once a finger travels further up or down than the slop and than sideways', () => {
    expect(axis.claims({ dx: 4, dy: -12, moveX: 0, moveY: 0 })).toBe(true);
    expect(axis.claims({ dx: 0, dy: 6, moveX: 0, moveY: 0 })).toBe(false);
    expect(axis.claims({ dx: 20, dy: 12, moveX: 0, moveY: 0 })).toBe(false);
  });

  it('measures the finger from the top edge and lands on the nearest item down, past one never measured', () => {
    const at =
      axis.along({ dx: 0, dy: 0, moveX: 999, moveY: 230 }) - axis.start({ left: 0, top: 200 });

    expect(nearestTarget(COLUMN, at, axis)).toBe('home');
  });
});

it('finds nothing to land on while no item has measured its box', () => {
  expect(nearestTarget(targets({ home: null }), 20, axisOf('vertical'))).toBeNull();
});

describe('a small capsule', () => {
  it('spans its dock as a row and keeps to its items width as a column', () => {
    expect([axisOf('horizontal').span, axisOf('vertical').span]).toEqual(['stretch', undefined]);
  });
});

const box = () => ({ left: 10, top: 20 });

const steps = () => ({ grab: vi.fn(), drag: vi.fn(), drop: vi.fn(), cancel: vi.fn() });

describe('measureStart', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts a column at the top of its box on the page, scroll included', () => {
    vi.stubGlobal('scrollY', 30);
    const found = vi.fn();

    measureStart(
      { getBoundingClientRect: box, measureInWindow: vi.fn() },
      axisOf('vertical'),
      found,
    );

    expect(found).toHaveBeenCalledWith(50);
  });

  it('starts a column at the top of its box when the page has not scrolled', () => {
    const found = vi.fn();

    measureStart(
      { getBoundingClientRect: box, measureInWindow: vi.fn() },
      axisOf('vertical'),
      found,
    );

    expect(found).toHaveBeenCalledWith(20);
  });

  it('starts a row at the left of its box on the page, scroll included', () => {
    vi.stubGlobal('scrollX', 5);
    const found = vi.fn();

    measureStart({ getBoundingClientRect: box, measureInWindow: vi.fn() }, axisOf(), found);

    expect(found).toHaveBeenCalledWith(15);
  });

  it('starts a row at the left of its box when the page has not scrolled', () => {
    const found = vi.fn();

    measureStart({ getBoundingClientRect: box, measureInWindow: vi.fn() }, axisOf(), found);

    expect(found).toHaveBeenCalledWith(10);
  });

  it('starts at its box on a native element that answers like the page but has no scroll', () => {
    vi.stubGlobal('scrollX', undefined);
    vi.stubGlobal('scrollY', undefined);
    const found = vi.fn();

    measureStart(
      { getBoundingClientRect: box, measureInWindow: vi.fn() },
      axisOf('vertical'),
      found,
    );
    measureStart({ getBoundingClientRect: box, measureInWindow: vi.fn() }, axisOf(), found);

    expect(found.mock.calls).toEqual([[20], [10]]);
  });

  it('asks a native view where it stands in the window', () => {
    const found = vi.fn();
    const node = { measureInWindow: (at: (x: number, y: number) => void) => at(7, 9) };

    measureStart(node, axisOf('vertical'), found);

    expect(found).toHaveBeenCalledWith(9);
  });

  it('finds nothing before the capsule has a view', () => {
    const found = vi.fn();

    measureStart(null, axisOf(), found);

    expect(found).not.toHaveBeenCalled();
  });
});

describe('slideConfig', () => {
  const DOWN = { dx: 0, dy: 20, moveX: 0, moveY: 120 };

  it('claims a move along its axis and keeps the touch once it has it', () => {
    const config = slideConfig(axisOf('vertical'), steps());

    expect(config.onMoveShouldSetPanResponderCapture(null, DOWN)).toBe(true);
    expect(config.onPanResponderTerminationRequest()).toBe(false);
  });

  it('hands each step of the slide on', () => {
    const on = steps();
    const config = slideConfig(axisOf('vertical'), on);

    config.onPanResponderGrant();
    config.onPanResponderMove(null, DOWN);
    config.onPanResponderRelease();
    config.onPanResponderTerminate();

    expect(on.grab).toHaveBeenCalledOnce();
    expect(on.drag).toHaveBeenCalledWith(DOWN);
    expect(on.drop).toHaveBeenCalledOnce();
    expect(on.cancel).toHaveBeenCalledOnce();
  });
});

describe('slideTarget', () => {
  const FAR = targets({
    home: { x: 6, y: 6, width: 44, height: 44 },
    search: { x: 6, y: 50, width: 44, height: 44 },
    far: { x: 6, y: 148, width: 44, height: 44 },
  });
  const drag = { dx: 0, dy: 0, moveX: 0, moveY: 230 };

  it('lands on the item under the finger, measured from the capsule in the app own points', () => {
    expect(
      slideTarget({ targets: FAR, drag, origin: 100, zoom: 2, axis: axisOf('vertical') }),
    ).toBe('search');
  });

  it('lands on nothing until the capsule knows where it starts', () => {
    expect(
      slideTarget({ targets: FAR, drag, origin: null, zoom: 1, axis: axisOf('vertical') }),
    ).toBeNull();
  });
});
