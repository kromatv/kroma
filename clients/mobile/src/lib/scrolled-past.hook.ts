import { useState } from 'react';
import { type SharedValue, useAnimatedReaction } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Whether a page has scrolled `after` points, drawn again only as that changes. */
export function useScrolledPast(scrollY: SharedValue<number> | undefined, after: number): boolean {
  const [past, setPast] = useState(false);
  useAnimatedReaction(
    () => (scrollY ? scrollY.value > after : false),
    (now, before) => {
      if (now !== before) {
        scheduleOnRN(setPast, now);
      }
    },
  );
  return past;
}
