import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';

/** Follows a page's scroller, for a bar that takes the page's title over once
 *  the page has scrolled `after` points. */
export function useBarFade(after: number) {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  return { fade: { scrollY, after }, onScroll };
}
