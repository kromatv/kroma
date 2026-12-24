import { type RefObject, useCallback, useRef, useState } from 'react';
import { Animated, type View } from 'react-native';
import { WEB } from '#ui/lib/platform';
import type { ScrollPosition } from '#ui/lib/scroll/scroll-position';
import type { ScrollAxis, ScrollExtent } from '#ui/lib/scroll/use-scroll-extent.hook';
import { useScrollOffset } from '#ui/lib/scroll/use-scroll-offset.hook';

interface AxisOffsetOptions {
  inner: RefObject<View | null>;
  extentRef: RefObject<ScrollExtent>;
  onScrolledChange: ((scrolled: boolean) => void) | undefined;
}

/** Follows a scroller along its axis: keeps the extent at the live offset, moves
 *  the `position` it answers with, and says when the start is left or reached. */
export function useAxisOffset(
  axis: ScrollAxis,
  { inner, extentRef, onScrolledChange }: AxisOffsetOptions,
) {
  const wasScrolled = useRef(false);
  const [position] = useState<ScrollPosition>(() => ({
    offset: new Animated.Value(0),
    content: inner,
  }));
  const driven = WEB || axis === 'x' ? null : position.offset;
  const report = useCallback(
    (offset: number) => {
      extentRef.current.offset = offset;
      if (!driven) {
        position.offset.setValue(offset);
      }
      const scrolled = offset > 1;
      if (scrolled !== wasScrolled.current) {
        wasScrolled.current = scrolled;
        onScrolledChange?.(scrolled);
      }
    },
    [driven, extentRef, position, onScrolledChange],
  );
  return { position, ...useScrollOffset(axis, report, driven) };
}
