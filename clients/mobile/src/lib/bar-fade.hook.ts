import {
  type SharedValue,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';

const FADE_ROOM = 24;

/** How far a page has scrolled, and the distance at which its own title is
 *  gone under the bar. */
export interface BarFade {
  scrollY: SharedValue<number>;
  after: number;
}

/** How much of what the bar takes over from the page shows, 0 to 1: nothing
 *  while the page's own title is in sight, all of it once that one is gone. */
export function faded({ scrollY, after }: BarFade): number {
  'worklet';
  return Math.min(Math.max((scrollY.value - after + FADE_ROOM) / FADE_ROOM, 0), 1);
}

/** Follows a page's scroller, for a bar that takes the page's title over once
 *  the page has scrolled `after` points. */
export function useBarFade(after: number) {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  return { fade: { scrollY, after }, onScroll };
}
