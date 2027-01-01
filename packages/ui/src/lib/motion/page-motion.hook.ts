import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import type {
  Animated,
  GestureResponderHandlers,
  PanResponderGestureState,
  View,
} from 'react-native';
import { useTowardsEnd } from '#ui/lib/language/direction';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useDragGuard } from '#ui/lib/pointer/drag-guard.hook';
import { keptPan, panHandlers } from '#ui/lib/pointer/pan-gestures';
import { drivenValue } from './driven-value';
import { type Ease, ease } from './ease';
import { settle } from './settle';

const SLOP = 8;
const CARRIED_MS = 240;
const PAST_THE_END = 0.24;
const ENOUGH = 0.18;
const LET_GO = { ms: 520, easing: ease.out } as const;

/** How a row of pages moves by itself: how long, and along which curve. */
export interface PageGlide {
  ms: number;
  easing: Ease;
}

interface PageMotionOptions {
  /** The page it stands on: a new one glides there. */
  page: number;
  /** How far a finger goes from one page to the next, in px. */
  stride: number;
  /** The first and the last page a finger reaches from here. */
  reach: Reach;
  /** No time at all jumps, under reduced motion. */
  glide: PageGlide;
  /** A finger let go nearest to another page than `page`. The row is already on its way there. */
  onLetGo: (page: number) => void;
  /** A finger took hold of the row. */
  onGrab?: () => void;
  /** The row came to rest on a page after it had moved. */
  onRest?: () => void;
}

/** Where a row of pages stands, and what the view a finger moves it by takes. */
export interface PageMotion {
  /** In pages: 1.5 is half way from the second to the third. */
  at: Animated.Value;
  host: RefObject<View | null>;
  handlers: GestureResponderHandlers | null;
}

type Gesture = PanResponderGestureState;

type Reach = readonly [number, number];

const within = (page: number, [first, last]: Reach) => Math.min(last, Math.max(first, page));

function heldBack(page: number, reach: Reach): number {
  const kept = within(page, reach);
  return kept + (page - kept) * PAST_THE_END;
}

/** Where a finger that let go of `page` with the row at `under` leaves it: a fifth of the way is enough to turn. */
function landing(page: number, under: number): number {
  const gone = under - page;
  if (Math.abs(gone) >= 1) {
    return Math.round(under);
  }
  return Math.abs(gone) > ENOUGH ? page + Math.sign(gone) : page;
}

const isAcross = ({ dx, dy }: Gesture) => Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy);

interface Finger {
  grab: () => void;
  drag: (gesture: Gesture) => void;
  drop: (gesture: Gesture) => void;
}

function useFinger(finger: Finger) {
  const grab = useStableCallback(finger.grab);
  const drag = useStableCallback(finger.drag);
  const drop = useStableCallback(finger.drop);
  const [pan] = useState(() =>
    keptPan({
      onMoveShouldSetPanResponderCapture: (_event, gesture) => isAcross(gesture),
      onPanResponderGrant: () => grab(),
      onPanResponderMove: (_event, gesture) => drag(gesture),
      onPanResponderRelease: (_event, gesture) => drop(gesture),
      onPanResponderTerminate: (_event, gesture) => drop(gesture),
    }),
  );
  return panHandlers(pan);
}

function glidingFrom(from: number, to: number, { ms, easing }: PageGlide): () => number {
  const since = Date.now();
  return () => {
    const gone = Date.now() - since;
    return gone < ms ? from + (to - from) * easing.native(gone / ms) : to;
  };
}

function useGlide(at: Animated.Value, { page, glide, onRest }: Readonly<PageMotionOptions>) {
  const bound = useRef<number | null>(page);
  const rest = useRef<number | null>(page);
  const stands = useRef(() => page);
  const settling = glide.ms === 0 ? glide : LET_GO;
  const arrived = useStableCallback(() => onRest?.());
  const go = (to: number, how: PageGlide) => {
    if (bound.current !== to) {
      bound.current = to;
      stands.current = glidingFrom(stands.current(), to, how);
      settle(at, rest, { to, ...how, onRest: arrived });
    }
  };
  const follow = useEffectEvent((to: number) => go(to, glide));
  useEffect(() => follow(page), [page]);

  return {
    take: () => {
      bound.current = null;
      rest.current = null;
      at.stopAnimation();
      return stands.current();
    },
    putAt: (place: number) => {
      stands.current = () => place;
      at.setValue(place);
    },
    letGoAt: (next: number) => go(next, settling),
  };
}

function useTravel({ stride, reach }: Readonly<PageMotionOptions>) {
  const along = useTowardsEnd(1);
  return (stood: number, travel: number) => heldBack(stood - (along * travel) / stride, reach);
}

function usePulledRow(at: Animated.Value, options: Readonly<PageMotionOptions>) {
  const { page, reach, onLetGo, onGrab } = options;
  const from = useRef(page);
  const { take, putAt, letGoAt } = useGlide(at, options);
  const under = useTravel(options);

  return useFinger({
    grab: () => {
      from.current = take();
      onGrab?.();
    },
    drag: ({ dx }) => putAt(under(from.current, dx)),
    drop: ({ dx, vx }) => {
      const pulledTo = under(from.current, dx + vx * CARRIED_MS);
      const next = within(landing(page, pulledTo), reach);
      letGoAt(next);
      if (next !== page) {
        onLetGo(next);
      }
    },
  });
}

/** Moves a row of pages, one value for everything that follows it: gliding to `page`, or under a finger. */
export function usePageMotion(options: Readonly<PageMotionOptions>): PageMotion {
  const [at] = useState(() => drivenValue(options.page));
  const host = useRef<View>(null);
  const handlers = usePulledRow(at, options);
  useDragGuard(host);

  return { at, host, handlers };
}
