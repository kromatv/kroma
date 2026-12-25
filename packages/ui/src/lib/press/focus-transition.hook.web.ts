import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
// A CSS transition: a JS animation of 20 tiles is too much for a television. The ring does not
// fade, as animating `box-shadow` cost a third of the frame rate on a Samsung LS03D.

import { useCallback, useState } from 'react';

import { motion } from '#ui/core/tokens';
import { type PressScale, pressScaleFor, useLongestSide } from '#ui/lib/press/press-dip';
import { ease } from '../motion/ease';
import { useScaledOnce } from './scaled-once.hook';

const DURATION = `${motion.duration.base}ms`;
const TIMING = ease.out.css;

// No `transform`: even at scale 1 it gives every tile its own layer.
const RING_ONLY = {} as const;

// Registered per scale, so every control of that size shares a class.
const scaled = (
  key: string,
  scale: number,
  duration: string,
  timing: string,
  scope: StyleScope,
  layered = false,
): Record<string, unknown> =>
  sharedStyle(
    `scale:${key}:${scale}`,
    {
      transform: [{ scale }],
      transitionProperty: 'transform',
      transitionDuration: duration,
      transitionTimingFunction: timing,
      ...(layered ? { willChange: 'transform' } : null),
    },
    scope,
  );

export function useFocusScale(focused: boolean, to: number): Record<string, unknown> {
  const scope = useStyleScope();
  const moves = useScaledOnce(to);

  if (!moves) {
    return RING_ONLY;
  }
  return scaled('focus', focused ? to : 1, DURATION, TIMING, scope, true);
}

const DURATION_FAST = `${motion.duration.fast}ms`;
const SPRING = ease.spring.css;

export function usePressScale(): PressScale {
  const scope = useStyleScope();

  const [pressed, setPressed] = useState(false);
  const { longest, onLayout } = useLongestSide();
  const onPressIn = () => setPressed(true);
  const onPressOut = useCallback(() => setPressed(false), []);
  return {
    pressed,
    onLayout,
    style: scaled(
      'press',
      pressed ? pressScaleFor(longest.current) : 1,
      DURATION_FAST,
      SPRING,
      scope,
    ),
    onPressIn,
    onPressOut,
  };
}
