// Focus transition, native (Apple TV / Android TV).
//
// Driven by Animated with `useNativeDriver`, so the scale runs on the UI thread
// and never crosses the bridge: the same compositor-only guarantee the web tier
// gets from a CSS transition. See transition.web.ts for the web half.

import { useCallback, useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { motion } from '#ui/core/tokens';
import { type PressScale, pressScaleFor, useLongestSide } from '#ui/lib/press/press-dip';
import { ease } from '../motion/ease';

const EASE = ease.out.native;

/** Nothing to animate: the control adds no animated node at all. */
const STILL: Record<string, unknown> = {};

/** An animated `transform: scale()` that eases to `to` while focused. A control
 *  that was never focused, or that has no scale, holds no animation. */
export function useFocusScale(focused: boolean, to: number): Record<string, unknown> {
  const [scale, setScale] = useState<Animated.Value | null>(null);
  if (focused && to !== 1 && !scale) {
    setScale(new Animated.Value(1));
  }

  useEffect(() => {
    if (!scale) {
      return undefined;
    }
    const anim = Animated.timing(scale, {
      toValue: focused ? to : 1,
      duration: motion.duration.base,
      easing: EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [focused, scale, to]);

  return scale ? { transform: [{ scale }] } : STILL;
}

type Touch = 'never' | 'down' | 'up';

/**
 * The design's press dip (`motion.pressScale`): the control shrinks under the
 * finger, then springs back with a touch of overshoot on release. The touch
 * half of the focus scale above - a phone PRESSES where a television FOCUSES -
 * wired by the kit's pressable paths so every control answers the finger the
 * same way. A control no finger has touched holds no animation.
 */
export function usePressScale(): PressScale {
  const [touch, setTouch] = useState<Touch>('never');
  const [value] = useState(() => new Animated.Value(1));
  const { longest, onLayout } = useLongestSide();

  const onPressIn = useCallback(() => {
    setTouch('down');
    // The dip is immediate feedback, so it eases fast and never bounces.
    Animated.timing(value, {
      toValue: pressScaleFor(longest.current),
      duration: motion.duration.fast,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [value, longest]);

  const onPressOut = useCallback(() => {
    setTouch('up');
    // The release is where the life is: the house spring overshoot.
    Animated.spring(value, { toValue: 1, speed: 30, bounciness: 9, useNativeDriver: true }).start();
  }, [value]);

  const style = touch === 'never' ? STILL : { transform: [{ scale: value }] };
  return { pressed: touch === 'down', style, onLayout, onPressIn, onPressOut };
}
