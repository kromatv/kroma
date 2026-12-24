import { type RefObject, useCallback, useRef } from 'react';
import type { LayoutChangeEvent, ScrollView, View } from 'react-native';
import { useFrostGlide } from '#ui/lib/gl-frost/context';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import type { Anchor } from '#ui/lib/scroll/reveal-contexts';
import { type Resting, revealOffset } from '#ui/lib/scroll/reveal-offset';
import { along, type ScrollExtent, scrollPoint } from '#ui/lib/scroll/use-scroll-extent.hook';

type Box = ReturnType<typeof along>;

interface Scrolled {
  scrollerRef: RefObject<ScrollView | null>;
  extentRef: RefObject<ScrollExtent>;
}

const ignoreALeavingView = () => {};

function useRest({ scrollerRef, extentRef }: Scrolled, resting: Resting): (box: Box) => void {
  const { axis, mode, lead, offsetFromStart } = resting;
  const reduced = useReducedMotion();
  const frost = useFrostGlide();
  return useCallback(
    (box: Box) => {
      const offset = revealOffset({ axis, mode, lead, offsetFromStart }, box, extentRef.current);
      if (mode === 'nearest' && offset === extentRef.current.offset) {
        return;
      }
      extentRef.current.offset = offset;
      if (reduced || !frost?.glide(scrollerRef.current, axis === 'x', offset)) {
        scrollerRef.current?.scrollTo({ ...scrollPoint(axis, offset), animated: !reduced });
      }
    },
    [axis, extentRef, frost, lead, mode, offsetFromStart, reduced, scrollerRef],
  );
}

/** What a scroller needs to bring an anchor where it rests what it shows, and to
 *  do it again once its content is long enough to. */
export function useAxisReveal(resting: Resting) {
  const { axis } = resting;
  const pointerDriving = usePointerDriving();
  const scroller = useRef<ScrollView>(null);
  // Must be the view itself: on the new architecture `getInnerViewNode()` answers
  // with a legacy numeric tag that `measureLayout` accepts and silently ignores.
  // react-native-web has no `innerViewRef`, hence the fallback.
  const inner = useRef<View>(null);
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const showing = useRef<Anchor | null>(null);
  const rest = useRest({ scrollerRef: scroller, extentRef: extent }, resting);
  const reveal = useCallback(
    (anchor: Anchor) => {
      showing.current = anchor;
      const content = inner.current ?? scroller.current?.getInnerViewNode();
      if (content) {
        const measured = (...layout: [number, number, number, number]) => rest(along(axis, layout));
        anchor.current?.measureLayout(content, measured, ignoreALeavingView);
      }
    },
    [axis, rest],
  );
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    extent.current.viewport = nativeEvent.layout[axis === 'x' ? 'width' : 'height'];
  };
  const onContentSizeChange = (width: number, height: number) => {
    extent.current.content = axis === 'x' ? width : height;
    if (showing.current && !pointerDriving()) {
      reveal(showing.current);
    }
  };
  return { scroller, inner, extent, reveal, handlers: { onLayout, onContentSizeChange } };
}
