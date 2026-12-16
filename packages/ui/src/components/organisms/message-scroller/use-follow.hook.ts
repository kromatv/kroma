import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import type { ScrollExtent } from '#ui/lib/scroll/use-scroll-extent.hook';
import { atEnd, endOf, settle, type Step } from './follow';

interface Rows {
  first: string | undefined;
  last: string | undefined;
}

type Grip = Pick<Step, 'following' | 'held'>;

interface Memory {
  seenRef: RefObject<ScrollExtent>;
  gripRef: RefObject<Grip>;
}

function useHoldOnPrepend({ first, last }: Rows, { seenRef, gripRef }: Memory) {
  const before = useRef({ first, last });
  useLayoutEffect(() => {
    const prepended = before.current.first !== first && before.current.last === last;
    const seen = seenRef.current;
    if (prepended && seen.content > 0) {
      gripRef.current = {
        ...gripRef.current,
        held: { offset: seen.offset, content: seen.content },
      };
    }
    before.current = { first, last };
  }, [first, last, seenRef, gripRef]);
}

/**
 * The transcript's scroll behaviour, over the view `scrollRef` is attached to
 * and the reports `onExtent` is handed (see `settle`). `behind` says the reader
 * has scrolled away from the newest row, and `jump` takes them back to it and
 * follows it again under `autoScroll`.
 */
function useFollow({ autoScroll, ...rows }: Rows & { autoScroll: boolean }) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const seen = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const grip = useRef<Grip>({ following: true, held: null });
  const [behind, setBehind] = useState(false);
  useHoldOnPrepend(rows, { seenRef: seen, gripRef: grip });
  const onExtent = (extent: Readonly<ScrollExtent>) => {
    const settled = settle({ ...grip.current, seen: seen.current, extent, autoScroll });
    grip.current = { following: settled.following, held: settled.held };
    if (settled.target !== null) {
      scrollRef.current?.scrollTo({ y: settled.target, animated: false });
    }
    seen.current = { ...extent, offset: settled.target ?? extent.offset };
    setBehind(!atEnd(seen.current));
  };
  const jump = useCallback(() => {
    grip.current = { ...grip.current, following: autoScroll };
    scrollRef.current?.scrollTo({ y: endOf(seen.current), animated: !reduced });
  }, [autoScroll, reduced]);
  return { scrollRef, onExtent, behind, jump };
}

export { useFollow };
