import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Follows a page's scroller, for a bar that takes the page's title over once
 *  the page has scrolled `after` points. `onNearEnd` runs once each time the
 *  page comes within a screen of its end. */
export function useBarFade(after: number, onNearEnd?: () => void) {
  const scrollY = useSharedValue(0);
  const told = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
    if (!onNearEnd) {
      return;
    }
    const { height } = event.contentSize;
    const isNear = height - event.contentOffset.y < 2 * event.layoutMeasurement.height;
    if (isNear && told.get() !== height) {
      scheduleOnRN(onNearEnd);
    }
    told.set(isNear ? height : 0);
  });
  return { fade: { scrollY, after }, onScroll };
}
