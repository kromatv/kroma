// A CSS transition per leg: an Animated value is a JS loop here, at the moment the JS thread is
// busiest. Not keyframes: react-native-web names a rule by its hash, so the same wobble could
// never run twice.

import { useEffect, useState } from 'react';
import type { Animated, ViewStyle } from 'react-native';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';

const TRAVEL_PX = 8;
const LEG_MS = 80;
const LEGS = [-TRAVEL_PX, TRAVEL_PX, -TRAVEL_PX, TRAVEL_PX, 0] as const;
const HOME = 0;

const LEG = {
  transitionProperty: 'transform',
  transitionDuration: `${LEG_MS}ms`,
  transitionTimingFunction: 'ease-in-out',
};

/** A transform that shakes once every time `at` changes, and nothing at all on
 * the first render or under reduced motion. */
export function useShake(at: number): Animated.WithAnimatedValue<ViewStyle> {
  const [travel, setTravel] = useState<number>(HOME);
  const reduced = useReducedMotion();

  const [seen, setSeen] = useState({ at: 0, reduced: false });
  if (seen.at !== at || seen.reduced !== reduced) {
    setSeen({ at, reduced });
    setTravel(at === 0 || reduced ? HOME : LEGS[0]);
  }

  useEffect(() => {
    if (at === 0 || reduced) {
      return undefined;
    }
    // Each leg is timed from the same instant, so a late timer costs its own leg only.
    const timers = LEGS.slice(1).map((to, leg) =>
      setTimeout(() => setTravel(to), (leg + 1) * LEG_MS),
    );
    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [at, reduced]);

  return { ...LEG, transform: [{ translateX: travel }] };
}
