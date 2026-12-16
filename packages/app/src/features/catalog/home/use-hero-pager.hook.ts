import { useHover, useReducedMotion } from '@kromatv/ui/kit';
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from 'react-native';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { pageAt, pageBy } from '#app/shared/layout/pager';

/** How long a page of the hero holds before it turns by itself. */
export const TURN_EVERY_MS = 8000;

/** The hero's pager: its width, the page it rests on, and how to turn it. */
export interface HeroPager {
  scroller: RefObject<ScrollView | null>;
  width: number;
  page: number;
  turnTo: (page: number) => void;
  follow: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  measure: (event: LayoutChangeEvent) => void;
}

/** Pages `count` titles a pager's width apart, keeping the page in view as the width changes. */
export function useHeroPager(count: number): HeroPager {
  const estimate = usePageWidth();
  const [measured, setMeasured] = useState(0);
  const width = measured > 0 ? measured : estimate;
  const scroller = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const realign = useEffectEvent((at: number) =>
    scroller.current?.scrollTo({ x: page * at, y: 0, animated: false }),
  );

  useEffect(() => {
    realign(width);
  }, [width]);

  return {
    scroller,
    width,
    page,
    turnTo: (to) => scroller.current?.scrollTo({ x: to * width, y: 0, animated: true }),
    follow: (event) => setPage(pageAt(event.nativeEvent.contentOffset.x, width, count)),
    measure: (event) => setMeasured(event.nativeEvent.layout.width),
  };
}

/** Whether a finger, a drag, the pointer or the focus holds the hero: `box` goes on it, `scroll` on its pager. */
export function useHold() {
  const [touched, setTouched] = useState(false);
  const [dragged, setDragged] = useState(false);
  const [focused, setFocused] = useState(false);
  const { hovered, hoverProps } = useHover();
  return {
    held: touched || dragged || focused || hovered,
    box: { ...hoverProps, onFocus: () => setFocused(true), onBlur: () => setFocused(false) },
    scroll: {
      onTouchStart: () => setTouched(true),
      onTouchEnd: () => setTouched(false),
      onTouchCancel: () => setTouched(false),
      onScrollBeginDrag: () => setDragged(true),
      onScrollEndDrag: () => setDragged(false),
    },
  };
}

interface AutoTurn {
  count: number;
  page: number;
  running: boolean;
  turnTo: (page: number) => void;
}

/** Turns the page every {@link TURN_EVERY_MS} while `running`, never under reduced motion; says if it turns. */
export function useAutoTurn({ count, page, running, turnTo }: Readonly<AutoTurn>): boolean {
  const still = useReducedMotion();
  const turning = count > 1 && running && !still;
  const turn = useEffectEvent((from: number) => turnTo(pageBy(from, 1, count)));

  useEffect(() => {
    if (!turning) {
      return undefined;
    }
    const timer = setTimeout(() => turn(page), TURN_EVERY_MS);
    return () => clearTimeout(timer);
  }, [turning, page]);

  return turning;
}

/** Whether the viewer stopped the hero turning by itself, and the press that stops or restarts it. */
export function usePause() {
  const [paused, setPaused] = useState(false);
  return { paused, toggle: () => setPaused((was) => !was) };
}

/** The page of `count` a hero with no pager of its own is on, and how to turn it. */
export function useTurns(count: number) {
  const [page, setPage] = useState(0);
  return {
    page,
    turnTo: (to: number) => setPage(pageBy(0, to, count)),
    turnBy: (by: number) => setPage(pageBy(page, by, count)),
  };
}
