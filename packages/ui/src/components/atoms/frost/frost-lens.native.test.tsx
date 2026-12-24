// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { act } from 'react';
import { Animated } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import type { GlassBackdropProps } from './frost.component';
import { FrostLens, type FrostLensProps } from './frost-lens.component';

const HOME = { x: 8, y: 6, width: 60, height: 44 };
const SEARCH = { ...HOME, x: 68 };
const FILL = { borderRadius: 22, backgroundColor: 'rgba(255, 255, 255, 0.12)' };
const TRAVEL_MS = 260;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Glass = (props: GlassBackdropProps) => null;

function lens(glass: Glass | undefined, first: Partial<FrostLensProps> = {}) {
  const draw = (props: Partial<FrostLensProps>) => (
    <KitProvider config={{ glass, ground: 'dark' }}>
      <FrostLens rect={HOME} durationMs={TRAVEL_MS} style={FILL} {...first} {...props} />
    </KitProvider>
  );
  const { container, rerender } = render(draw({}));
  return { container, set: (props: Partial<FrostLensProps>) => rerender(draw(props)) };
}

const bareGlass: Glass = () => null;

const fills = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('div'), (node) => getComputedStyle(node).backgroundColor);

function watchScale() {
  const timing = vi.spyOn(Animated, 'timing');
  return () => timing.mock.calls.map(([, { toValue }]) => toValue);
}

describe('the lens of a bar', () => {
  it('is a glass of its own in the colour and at the corners of its fill', () => {
    const glass = vi.fn((_props: GlassBackdropProps) => null);

    const { container } = lens(glass);

    expect(glass.mock.lastCall?.[0]).toMatchObject({ kind: 'lens', wash: FILL.backgroundColor });
    expect(glass.mock.lastCall?.[0].style).toContainEqual({ borderRadius: 22 });
    expect(fills(container)).not.toContain(FILL.backgroundColor);
  });

  it('is its fill where the platform draws no glass', () => {
    const { container } = lens(undefined, { swells: true });

    expect(fills(container)).toContain(FILL.backgroundColor);
  });
});

describe('a lens that swells', () => {
  it('stays up for as long as a finger holds it', () => {
    const { set } = lens(bareGlass, { swells: true });
    const scales = watchScale();

    set({ held: true });
    const lifted = scales();
    set({ held: false });

    expect(lifted).toEqual([1.22]);
    expect(scales()).toEqual([1.22, 1]);
  });

  it('rises as it leaves for another place and settles as it lands', () => {
    const { set } = lens(bareGlass, { swells: true });
    const scales = watchScale();

    set({ rect: SEARCH });
    act(() => {
      vi.advanceTimersByTime(TRAVEL_MS - 1);
    });
    const onTheWay = scales();
    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(onTheWay).toEqual([1.22]);
    expect(scales()).toEqual([1.22, 1]);
  });

  it('lies still when it is handed the same place again', () => {
    const { set } = lens(bareGlass, { swells: true });
    const scales = watchScale();

    set({ rect: { ...HOME } });

    expect(scales()).toEqual([]);
  });

  it('is what the bar asks for, and no other lens does it', () => {
    const { set } = lens(bareGlass);
    const scales = watchScale();

    set({ rect: SEARCH, held: true });

    expect(scales()).toEqual([]);
  });
});
