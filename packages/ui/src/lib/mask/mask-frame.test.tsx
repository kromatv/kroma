// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScrollPosition } from '#ui/lib/scroll/scroll-position';
import { layout } from '#ui/testing';
import { useMaskFrame } from './mask-frame.hook';

const draws = vi.fn();

function Content({ position }: Readonly<{ position: ScrollPosition }>) {
  const { probe, frame, onLayout } = useMaskFrame(position);
  draws(frame);
  return (
    <View testID="box" onLayout={onLayout}>
      <View ref={probe} testID="probe" />
      <Text>{frame ? `${frame.height} px at ${frame.top}` : 'not measured'}</Text>
    </View>
  );
}

function laidOut(height: number) {
  layout(screen.getByTestId('box'), { height });
  act(() => {
    vi.runAllTimers();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  draws.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useMaskFrame', () => {
  it('measures nothing before the scroller has its content', () => {
    render(<Content position={{ offset: new Animated.Value(0), content: createRef<View>() }} />);

    laidOut(500);

    expect(screen.getByText('not measured')).toBeTruthy();
  });

  it('says how high the content is and where it starts', () => {
    const position = { offset: new Animated.Value(0), content: createRef<View>() };
    render(
      <View ref={position.content}>
        <Content position={position} />
      </View>,
    );
    Object.defineProperty(screen.getByTestId('probe'), 'offsetTop', { value: 300 });

    laidOut(500);

    expect(screen.getByText('500 px at 300')).toBeTruthy();
  });

  it('does not draw again for a measure that finds the same', () => {
    const position = { offset: new Animated.Value(0), content: createRef<View>() };
    render(
      <View ref={position.content}>
        <Content position={position} />
      </View>,
    );
    laidOut(500);
    laidOut(500);
    draws.mockClear();

    laidOut(500);

    expect(draws).not.toHaveBeenCalled();
  });
});
