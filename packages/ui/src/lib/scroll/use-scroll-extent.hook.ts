import type { RefObject } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** The axis a scroller moves along. */
type ScrollAxis = 'x' | 'y';

/** What a scroller knows of itself along its axis, in px. */
interface ScrollExtent {
  offset: number;
  viewport: number;
  content: number;
}

/**
 * The `ScrollView` handlers that keep `extent` current along `axis`.
 * `onResize` runs once the viewport or the content has a new size.
 */
function useScrollExtent(axis: ScrollAxis, extent: RefObject<ScrollExtent>, onResize: () => void) {
  return {
    onLayout: (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      extent.current.viewport = axis === 'x' ? width : height;
      onResize();
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      extent.current.offset = event.nativeEvent.contentOffset[axis];
    },
    onContentSizeChange: (width: number, height: number) => {
      extent.current.content = axis === 'x' ? width : height;
      onResize();
    },
  };
}

/** The point along `axis` a `scrollTo` request names. */
function scrollPoint(axis: ScrollAxis, to: number): { x: number } | { y: number } {
  return axis === 'x' ? { x: to } : { y: to };
}

export type { ScrollAxis, ScrollExtent };
export { scrollPoint, useScrollExtent };
