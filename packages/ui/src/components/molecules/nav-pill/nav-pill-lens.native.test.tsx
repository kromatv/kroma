// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LensRect } from './nav-pill-context';
import { Lens } from './nav-pill-lens.component';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, Platform: { ...actual.Platform, OS: 'ios' } };
});

afterEach(() => {
  vi.restoreAllMocks();
});

const HOME: LensRect = { x: 8, y: 4, width: 96, height: 44 };
const SEARCH: LensRect = { x: 128, y: 4, width: 120, height: 44 };
const PROFILE: LensRect = { x: 320, y: 4, width: 96, height: 44 };

type SpringConfig = Parameters<typeof Animated.spring>[1];

function drawn(node: Element | null): HTMLElement {
  if (!(node instanceof HTMLElement)) {
    throw new TypeError('the lens drew nothing');
  }
  return node;
}

function lens(rect: LensRect | null, chase = false) {
  const spring = vi.spyOn(Animated, 'spring');
  const timing = vi.spyOn(Animated, 'timing');
  spring.mockClear();
  timing.mockClear();
  const { container, rerender } = render(<Lens rect={rect} chase={chase} tone="accent" />);
  const track = () => drawn(container.firstElementChild);
  return {
    container,
    spring,
    timing,
    track,
    face: () => drawn(track().firstElementChild),
    move: (next: LensRect | null) => rerender(<Lens rect={next} chase={chase} tone="accent" />),
  };
}

const springs = (view: ReturnType<typeof lens>): SpringConfig[] =>
  view.spring.mock.calls.map(([, config]) => config);

function firstSpring(chase: boolean): SpringConfig {
  const view = lens(HOME, chase);
  view.move(SEARCH);
  const [config] = springs(view);
  if (!config) {
    throw new Error('the lens never travelled');
  }
  return config;
}

function overshoot({ stiffness = 0, damping = 0, mass = 1 }: SpringConfig) {
  const ratio = damping / (2 * Math.sqrt(stiffness * mass));
  return Math.exp((-ratio * Math.PI) / Math.sqrt(1 - ratio * ratio));
}

describe('the lens on native', () => {
  it('takes its first rect without travelling to it', () => {
    const view = lens(HOME);
    expect(view.spring).not.toHaveBeenCalled();
    expect(view.timing).not.toHaveBeenCalled();
    expect(view.track().style.transform).toBe(`translateX(${HOME.x}px) translateY(${HOME.y}px)`);
    expect(view.face().style.width).toBe(`${HOME.width}px`);
    expect(view.track().style.opacity).toBe('1');
  });

  it('sits on the row the item measured', () => {
    const view = lens(HOME);
    expect(getComputedStyle(view.face()).top).toBe('0px');
    expect(view.face().style.height).toBe(`${HOME.height}px`);
  });

  it('travels along the row and nowhere else', () => {
    const view = lens(HOME);
    view.move(SEARCH);
    expect(springs(view).map((config) => config.toValue)).toEqual([SEARCH.x, SEARCH.width]);
  });

  it('slides on the compositor, and lays out only a change of width', () => {
    const view = lens(HOME);
    view.move(SEARCH);
    expect(springs(view).map((config) => config.useNativeDriver)).toEqual([true, false]);
  });

  it('lays out nothing at all between two items of one width', () => {
    const view = lens(HOME);
    view.move(PROFILE);
    expect(springs(view).map((config) => config.toValue)).toEqual([PROFILE.x]);
  });

  it('lands a long travel within two percent of it, never half an item past', () => {
    expect(overshoot(firstSpring(false))).toBeLessThan(0.02);
    expect(overshoot(firstSpring(true))).toBeLessThan(0.02);
  });

  it('keeps up with a sliding finger by stiffening the spring', () => {
    expect(firstSpring(true).stiffness).toBeGreaterThan(firstSpring(false).stiffness ?? 0);
  });

  it('stays put when the item hands it the same rect again', () => {
    const view = lens(HOME);
    view.move({ ...HOME });
    expect(view.spring).not.toHaveBeenCalled();
  });

  it('fades where it stands when no item owns it', () => {
    const view = lens(HOME);
    view.move(null);
    expect(view.timing.mock.calls.map(([, config]) => config.toValue)).toEqual([0]);
    expect(view.spring).not.toHaveBeenCalled();
    expect(view.track().style.transform).toBe(`translateX(${HOME.x}px) translateY(${HOME.y}px)`);
  });

  it('comes back where it left when the same item claims it again', () => {
    const view = lens(HOME);
    view.move(null);
    view.move(HOME);
    expect(view.timing.mock.calls.map(([, config]) => config.toValue)).toEqual([0, 1]);
    expect(view.spring).not.toHaveBeenCalled();
  });

  it('draws nothing at all until an item claims it', () => {
    expect(lens(null).container.innerHTML).toBe('');
  });
});
