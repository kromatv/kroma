import type { Direction } from '@kromatv/spatial-nav';
import { useRef } from 'react';
import type { ScrollView } from 'react-native';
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

const ignore = () => {};

/** A scroller that its arrow keys move a step at a time while it holds the
 *  focus, and that lets the key go once it is at the end the key points to. */
function useKeyScroll(axis: ScrollAxis) {
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollView>(null);
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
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
  const handlers = useScrollExtent(axis, extent, ignore);
  return { scroller, onKey, handlers };
}

export { useKeyScroll };
