import { useWearsGlass } from '@kromatv/ui/kit';
import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation';
import { use } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** What the bar over a page covers of it: `fixed` is the room a body that holds
 *  still leaves for it, `scrolling` the one a page leaves whose body scrolls
 *  under it, and `bar` its height where it stands over the page. */
export interface BarRoom {
  fixed: number;
  scrolling: number;
  bar: number;
}

/** The {@link BarRoom} of the page being drawn. A bar of glass stands over the
 *  page, any other above it; with no bar, what is covered is the status bar. */
export function useBarRoom(): BarRoom {
  const { top } = useSafeAreaInsets();
  const height = use(HeaderHeightContext) ?? 0;
  const glass = useWearsGlass();
  if (!use(HeaderShownContext)) {
    return { fixed: top, scrolling: top, bar: 0 };
  }
  const bar = glass ? height : 0;
  return { fixed: bar, scrolling: 0, bar };
}

/** What a scroller under the bar is given, so its content starts below the bar
 *  and passes under it. */
export function useUnderBar() {
  const shown = use(HeaderShownContext);
  return { contentInsetAdjustmentBehavior: shown ? 'automatic' : 'never' } as const;
}
