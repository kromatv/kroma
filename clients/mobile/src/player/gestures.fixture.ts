import { act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

interface Touch {
  x: number;
  scale: number;
  canceled: boolean;
}

type Step = 'onBegin' | 'onUpdate' | 'onDeactivate' | 'onFinalize';
type Handlers = Partial<Record<Step, (touch: Touch) => void>>;
type Gesture = 'pan' | 'tap' | 'doubleTap' | 'pinch';

const handlers: Partial<Record<Gesture, Handlers>> = {};

const heard = (gesture: Gesture) => (config: Handlers) => {
  handlers[gesture] = config;
  return gesture;
};

/** Makes the finger do one step of a gesture on what is rendered. */
export function touch(gesture: Gesture, step: Step, at: Partial<Touch> = {}) {
  act(() => handlers[gesture]?.[step]?.({ x: 0, scale: 1, canceled: false, ...at }));
}

vi.doMock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: ReactNode }) => children,
  usePanGesture: heard('pan'),
  usePinchGesture: heard('pinch'),
  useTapGesture: (config: Handlers & { numberOfTaps?: number }) =>
    heard(config.numberOfTaps === 2 ? 'doubleTap' : 'tap')(config),
  useCompetingGestures: () => 'competing',
  useExclusiveGestures: () => 'exclusive',
}));
