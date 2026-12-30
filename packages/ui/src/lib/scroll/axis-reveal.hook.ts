import { type RefObject, useRef, useState } from 'react';
import type { LayoutChangeEvent, ScrollView, View } from 'react-native';
import { useFrostGlide } from '#ui/lib/gl-frost/context';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { WEB } from '#ui/lib/platform';
import { createEdgeWatch } from '#ui/lib/scroll/edge-watch';
import { createHandScroll, type HandScroll } from '#ui/lib/scroll/hand-scroll';
import type { Anchor } from '#ui/lib/scroll/reveal-contexts';
import { type Resting, revealOffset } from '#ui/lib/scroll/reveal-offset';
import { along, type ScrollExtent, scrollPoint } from '#ui/lib/scroll/use-scroll-extent.hook';

type Box = ReturnType<typeof along>;

interface Scrolled {
  scrollerRef: RefObject<ScrollView | null>;
  extentRef: RefObject<ScrollExtent>;
  hand: HandScroll;
}

const ignoreALeavingView = () => {};

function useRest({ scrollerRef, extentRef, hand }: Scrolled, resting: Resting): (box: Box) => void {
  const { axis, mode, lead, offsetFromStart } = resting;
  const reduced = useReducedMotion();
  const frost = useFrostGlide();
  return (box: Box) => {
    const offset = revealOffset({ axis, mode, lead, offsetFromStart }, box, extentRef.current);
    if (mode === 'nearest' && offset === extentRef.current.offset) {
      return;
    }
    extentRef.current.offset = offset;
    hand.send(offset);
    if (reduced || !frost?.glide(scrollerRef.current, axis === 'x', offset)) {
      scrollerRef.current?.scrollTo({ ...scrollPoint(axis, offset), animated: !reduced });
    }
  };
}

type Place = (anchor: Anchor, placed: (box: Box) => void) => void;

/** Tells whether a hand took the scroller, and the edges it brought near. */
function useHandMoves({ extentRef, hand }: Omit<Scrolled, 'scrollerRef'>, place: Place) {
  const [edges] = useState(createEdgeWatch);
  const checkEdges = () => {
    if (hand.taken()) {
      edges.check(extentRef.current, (edge, at) => place(edge, ({ top }) => at(top)));
    }
  };
  const onMove = useStableCallback(() => {
    hand.move(extentRef.current);
    checkEdges();
  });
  return { watch: edges.watch, checkEdges, onMove };
}

interface Scroller extends Pick<Scrolled, 'scrollerRef'> {
  axis: Resting['axis'];
}

function usePlace({ axis, scrollerRef }: Scroller) {
  // The view itself: on the new architecture `getInnerViewNode()` gives a numeric tag that
  // `measureLayout` accepts and ignores. react-native-web has no `innerViewRef`.
  const inner = useRef<View>(null);
  const place: Place = (anchor, placed) => {
    const content = inner.current ?? scrollerRef.current?.getInnerViewNode();
    if (content) {
      const measured = (...layout: [number, number, number, number]) => placed(along(axis, layout));
      anchor.current?.measureLayout(content, measured, ignoreALeavingView);
    }
  };
  return { inner, place };
}

/** What a scroller needs to bring an anchor where it rests what it shows, and to
 *  do it again once its content is long enough to. */
export function useAxisReveal(resting: Resting) {
  const { axis } = resting;
  const pointerDriving = usePointerDriving();
  const scroller = useRef<ScrollView>(null);
  const { inner, place } = usePlace({ axis, scrollerRef: scroller });
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const showing = useRef<Anchor | null>(null);
  const [hand] = useState(() => createHandScroll(axis));
  const rest = useRest({ scrollerRef: scroller, extentRef: extent, hand }, resting);
  const { checkEdges, ...moves } = useHandMoves({ extentRef: extent, hand }, place);
  const reveal = (anchor: Anchor) => {
    showing.current = anchor;
    place(anchor, rest);
  };
  const isPointed = () => pointerDriving() || (!WEB && hand.taken());
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    extent.current.viewport = nativeEvent.layout[axis === 'x' ? 'width' : 'height'];
  };
  const onContentSizeChange = (width: number, height: number) => {
    extent.current.content = axis === 'x' ? width : height;
    if (showing.current && !isPointed()) {
      reveal(showing.current);
    }
    checkEdges();
  };
  const handlers = { onLayout, onContentSizeChange };
  return { scroller, inner, extent, reveal, handlers, ...moves };
}
