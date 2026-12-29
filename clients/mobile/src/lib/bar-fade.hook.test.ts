// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useBarFade } from './bar-fade.hook';

vi.mock('react-native-reanimated', () => import('./reanimated.fixture'));
vi.mock('react-native-worklets', () => ({ scheduleOnRN: (run: () => void) => run() }));

const SCREEN = 800;

const at = (y: number, height: number) => ({
  nativeEvent: {
    contentOffset: { y },
    contentSize: { height },
    layoutMeasurement: { height: SCREEN },
  },
});

function scroller(onNearEnd?: () => void) {
  const { result } = renderHook(() => useBarFade(100, onNearEnd));
  const scroll = (y: number, height: number) =>
    act(() => {
      Reflect.apply(result.current.onScroll, undefined, [at(y, height)]);
    });
  return { result, scroll };
}

describe('a page that scrolls under its bar', () => {
  it('tells the bar how far it went', () => {
    const { result, scroll } = scroller();

    scroll(240, 3000);

    expect(result.current.fade.scrollY.value).toBe(240);
  });

  it('says once that its end comes near, and again once it grew', () => {
    const onNearEnd = vi.fn();
    const { scroll } = scroller(onNearEnd);

    scroll(1400, 3000);
    const far = onNearEnd.mock.calls.length;
    scroll(1500, 3000);
    scroll(1600, 3000);
    const near = onNearEnd.mock.calls.length;
    scroll(1600, 5000);
    scroll(3500, 5000);

    expect([far, near, onNearEnd.mock.calls.length]).toEqual([0, 1, 2]);
  });
});
