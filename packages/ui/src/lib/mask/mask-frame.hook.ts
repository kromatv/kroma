import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Animated, LayoutChangeEvent, View } from 'react-native';
import type { ScrollPosition } from '#ui/lib/scroll/scroll-position';

const REMEASURE_MS = 120;

/** Where a masked content sits in its scroller, in px of the scrolled content. */
export interface MaskFrame {
  top: number;
  height: number;
}

const settled = (was: MaskFrame | null, next: MaskFrame) =>
  was?.top === next.top && was.height === next.height ? was : next;

function onScrolled(offset: Animated.Value, report: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const id = offset.addListener(() => {
    timer ??= setTimeout(() => {
      timer = undefined;
      report();
    }, REMEASURE_MS);
  });
  return () => {
    offset.removeListener(id);
    clearTimeout(timer);
  };
}

/** Measures a content inside the scroller of `position`, on its own layout and again as
 * the scroller moves, since what lies above it may have grown. `probe` goes on a view at
 * its top, `onLayout` on its box; `frame` is `null` until the first measure. */
export function useMaskFrame(position: ScrollPosition) {
  const probe = useRef<View>(null);
  const height = useRef(0);
  const [frame, setFrame] = useState<MaskFrame | null>(null);

  const measure = () => {
    const content = position.content.current;
    if (!content) {
      return;
    }
    probe.current?.measureLayout(
      content,
      (_left, top) => setFrame((was) => settled(was, { top, height: height.current })),
      () => {},
    );
  };
  const remeasure = useEffectEvent(measure);

  useEffect(() => onScrolled(position.offset, () => remeasure()), [position]);

  const onLayout = (event: LayoutChangeEvent) => {
    height.current = event.nativeEvent.layout.height;
    measure();
  };

  return { probe, frame, onLayout };
}
