import { useWearsGlass } from '@kromatv/ui/kit';
import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation';
import { use } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrolledContext } from '#mobile/lib/scrolled-context';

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

type Scrolled = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;

/** What a scroller under the bar is given, so its content starts below the bar
 *  and passes under it, blurred. A page that follows its own scroller hands its
 *  `onScroll` here. */
export function useUnderBar(onScroll?: Scrolled) {
  const shown = use(HeaderShownContext);
  const scrollY = use(ScrolledContext);
  const { bar } = useBarRoom();
  return {
    contentInsetAdjustmentBehavior: shown ? 'automatic' : 'never',
    scrollEventThrottle: 16,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY?.set(event.nativeEvent.contentOffset.y + bar);
      onScroll?.(event);
    },
  } as const;
}

/** The content of a scroller given `useUnderBar()` that fills the page. iOS adds
 *  the bar and the phone's bottom edge to what scrolls, so they are left out of
 *  the height, and a page that fits does not scroll. A scroller told not to
 *  bounce asks for the `always` inset: with `automatic`, iOS adds nothing to one
 *  that cannot move, and its content starts behind the bar. */
export function useFilledPage() {
  const shown = use(HeaderShownContext);
  const { bar } = useBarRoom();
  const { bottom } = useSafeAreaInsets();
  return { flexGrow: 1, marginBottom: shown ? bar + bottom : 0 };
}
