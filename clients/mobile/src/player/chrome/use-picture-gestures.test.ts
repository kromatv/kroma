// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { usePictureGestures } from './use-picture-gestures.hook';

interface Gesture {
  runOnJS: boolean;
  numberOfTaps?: number;
  onDeactivate: (event: { x?: number; scale?: number; canceled?: boolean }) => void;
}

const same = vi.hoisted(() => (gesture: unknown) => gesture);
vi.mock('react-native-gesture-handler', () => ({
  useTapGesture: same,
  usePinchGesture: same,
  useExclusiveGestures: (...first: unknown[]) => first,
  useCompetingGestures: (pinch: unknown, taps: unknown[]) => [pinch, ...taps],
}));

const touch = { onTap: vi.fn(), onDoubleTap: vi.fn(), onPinch: vi.fn() };

function gestures() {
  const { result } = renderHook<unknown, unknown>(() => usePictureGestures(touch));
  return z.array(z.custom<Gesture>()).parse(result.current);
}

it('tells a pinch, two taps and one tap apart', () => {
  const [pinch, twice, once] = gestures();

  pinch?.onDeactivate({ scale: 2 });
  twice?.onDeactivate({ x: 40, canceled: false });
  once?.onDeactivate({});

  expect(touch.onPinch).toHaveBeenCalledWith(2);
  expect(touch.onDoubleTap).toHaveBeenCalledWith(40);
  expect(touch.onTap).toHaveBeenCalledOnce();
  expect([pinch, twice, once].map((one) => one?.numberOfTaps)).toEqual([undefined, 2, undefined]);
});

it('leaves out two taps the system took back', () => {
  touch.onDoubleTap.mockClear();

  gestures()[1]?.onDeactivate({ x: 40, canceled: true });

  expect(touch.onDoubleTap).not.toHaveBeenCalled();
});

it('answers on the thread its callbacks live on', () => {
  expect(gestures().every((gesture) => gesture.runOnJS)).toBe(true);
});
