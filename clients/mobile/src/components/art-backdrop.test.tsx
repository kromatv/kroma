// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import type { SharedValue } from 'react-native-reanimated';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('react-native-reanimated', async () => {
  const { View } = await import('react-native');
  return { default: { View }, useAnimatedStyle: (style: () => object) => style() };
});

const { ArtBackdrop } = await import('./art-backdrop.component');

function scrolled(value: number): SharedValue<number> {
  return {
    value,
    get: () => value,
    set: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    modify: () => undefined,
  };
}

function transformOf(container: HTMLElement): string {
  const frame = container.firstElementChild;
  return frame instanceof HTMLElement ? frame.style.transform : '';
}

afterEach(cleanup);

describe('the artwork behind a title', () => {
  it('stands still without a scroll to follow', () => {
    const { container } = render(<ArtBackdrop art={null} seed="itm_1" />);

    expect(transformOf(container)).toBe('translateY(0px) scale(1)');
  });

  it('grows as the page is pulled down past its top', () => {
    const { container } = render(
      <ArtBackdrop art={null} seed="itm_1" stretch={{ scrollY: scrolled(-40), height: 400 }} />,
    );

    expect(transformOf(container)).toBe('translateY(-20px) scale(1.1)');
  });

  it('keeps its size while the page scrolls up', () => {
    const { container } = render(
      <ArtBackdrop art={null} seed="itm_1" stretch={{ scrollY: scrolled(120), height: 400 }} />,
    );

    expect(transformOf(container)).toBe('translateY(0px) scale(1)');
  });
});
