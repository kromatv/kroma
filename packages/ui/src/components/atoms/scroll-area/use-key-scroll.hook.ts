import type { Direction } from '@kromatv/spatial-nav';
import { type RefObject, useRef, useState } from 'react';
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import {
  type ScrollAxis,
  type ScrollExtent,
  scrollPoint,
  useScrollExtent,
} from '#ui/lib/scroll/use-scroll-extent.hook';
import { stepOffset } from '#ui/lib/scroll/scroll-offsets';

const TOWARD: Readonly<Record<ScrollAxis, Partial<Record<Direction, 1 | -1>>>> = {
  x: { left: -1, right: 1 },
  y: { up: -1, down: 1 },
};

const ROUNDING = 1;

function useMeasuredSize(extent: RefObject<ScrollExtent>) {
  const [size, setSize] = useState({ viewport: 0, content: 0 });
  const onResize = () => {
    const { viewport, content } = extent.current;
    if (viewport > 0 && (viewport !== size.viewport || content !== size.content)) {
      setSize({ viewport, content });
    }
  };
  return { size, onResize };
}

/** A scroller that its arrow keys move a step at a time while it holds the
 *  focus, and that lets the key go once it is at the end the key points to.
 *  `size` is what it shows and what it holds, as last measured, and `offset`
 *  follows the scroll. */
function useKeyScroll(axis: ScrollAxis) {
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollView>(null);
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const [offset] = useState(() => new Animated.Value(0));
  const { size, onResize } = useMeasuredSize(extent);
  const onKey = (direction: Direction): boolean => {
    const toward = TOWARD[axis][direction];
    if (toward === undefined) {
      return false;
    }
    const next = stepOffset(extent.current, toward);
    if (next === extent.current.offset) {
      return false;
    }
    extent.current.offset = next;
    scroller.current?.scrollTo({ ...scrollPoint(axis, next), animated: !reduced });
    return true;
  };
  const handlers = useScrollExtent(axis, extent, onResize);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    handlers.onScroll(event);
    offset.setValue(extent.current.offset);
  };
  const scrolls = size.content - size.viewport > ROUNDING;
  return { scroller, offset, size, scrolls, onKey, handlers: { ...handlers, onScroll } };
}

export { useKeyScroll };
