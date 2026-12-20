// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Lens, lensFor } from './alphabet-rail-lens';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, Platform: { ...actual.Platform, OS: 'ios' } };
});

afterEach(() => {
  vi.restoreAllMocks();
});

type LensBox = ReturnType<typeof lensFor>;

const ROW_H = 24;

function drawn(node: Element | null): HTMLElement {
  if (!(node instanceof HTMLElement)) {
    throw new TypeError('the lens drew nothing');
  }
  return node;
}

function lens(box: LensBox | null, chase = false) {
  const spring = vi.spyOn(Animated, 'spring');
  const timing = vi.spyOn(Animated, 'timing');
  spring.mockClear();
  timing.mockClear();
  const { container, rerender } = render(<Lens box={box} chase={chase} />);
  const track = () => drawn(container.firstElementChild);
  return {
    container,
    spring,
    timing,
    track,
    face: () => drawn(track().firstElementChild),
    move: (next: LensBox | null) => rerender(<Lens box={next} chase={chase} />),
  };
}

const springs = (view: ReturnType<typeof lens>) =>
  view.spring.mock.calls.map(([, config]) => [config.toValue, config.useNativeDriver]);

function stiffness(chase: boolean) {
  const view = lens(lensFor([0, 0], ROW_H), chase);
  view.move(lensFor([4, 4], ROW_H));
  return Number(view.spring.mock.calls.at(-1)?.[1].stiffness);
}

describe('the lens on native', () => {
  it('takes its first box without travelling to it', () => {
    const box = lensFor([0, 0], ROW_H);
    const view = lens(box);
    expect(view.spring).not.toHaveBeenCalled();
    expect(view.track().style.transform).toBe(`translateX(${box.x}px) translateY(${box.y}px)`);
    expect(view.face().style.width).toBe(`${box.width}px`);
    expect(view.face().style.height).toBe(`${box.height}px`);
    expect(view.track().style.opacity).toBe('1');
  });

  it('slides to every box after that on the compositor, and lays out only its new size', () => {
    const view = lens(lensFor([0, 0], ROW_H));
    const next = lensFor([3, 5], ROW_H);
    view.move(next);
    expect(springs(view)).toEqual([
      [next.x, true],
      [next.width, false],
      [next.y, true],
      [next.height, false],
    ]);
  });

  it('lays out nothing when the stretch on screen keeps its length', () => {
    const view = lens(lensFor([1, 3], ROW_H));
    const next = lensFor([4, 6], ROW_H);
    view.move(next);
    expect(springs(view)).toEqual([
      [next.x, true],
      [next.y, true],
    ]);
  });

  it('keeps up with a scrubbing finger by stiffening the spring', () => {
    expect(stiffness(true)).toBeGreaterThan(stiffness(false));
  });

  it('fades where it stands when the host reports no range', () => {
    const placed = lensFor([1, 2], ROW_H);
    const view = lens(placed);
    view.move(null);
    expect(view.timing.mock.calls.map(([, config]) => config.toValue)).toEqual([0]);
    expect(view.spring).not.toHaveBeenCalled();
    expect(view.track().style.transform).toBe(
      `translateX(${placed.x}px) translateY(${placed.y}px)`,
    );
    expect(view.face().style.height).toBe(`${placed.height}px`);
  });

  it('draws nothing at all until a range arrives', () => {
    expect(lens(null).container.innerHTML).toBe('');
  });
});
