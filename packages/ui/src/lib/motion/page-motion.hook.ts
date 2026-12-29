import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderHandlers,
  type PanResponderGestureState,
  type View,
} from 'react-native';
import { useTowardsEnd } from '#ui/lib/language/direction';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useDragGuard } from '#ui/lib/pointer/drag-guard.hook';
import { keptPan, panHandlers } from '#ui/lib/pointer/pan-gestures';
import { type Ease, ease } from './ease';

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
  /** A finger let go nearest to another page than `page`. */
  onLetGo: (page: number) => void;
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

function glideTo(at: Animated.Value, page: number, { ms, easing }: PageGlide): void {
  if (ms === 0) {
    at.setValue(page);
    return;
  }
  Animated.timing(at, {
    toValue: page,
    duration: ms,
    easing: easing.native,
    useNativeDriver: true,
  }).start();
}

function useGlide(at: Animated.Value, { page, glide }: Readonly<PageMotionOptions>) {
  const letGo = useRef(false);
  const settling = glide.ms === 0 ? glide : LET_GO;
  const follow = useEffectEvent((to: number) => {
    glideTo(at, to, letGo.current ? settling : glide);
    letGo.current = false;
  });
  useEffect(() => follow(page), [page]);

  return (next: number) => {
    letGo.current = next !== page;
    if (next === page) {
      glideTo(at, page, settling);
    }
  };
}

/** Moves a row of pages, one value for everything that follows it: gliding to `page`, or under a finger. */
export function usePageMotion(options: Readonly<PageMotionOptions>): PageMotion {
  const { page, stride, reach, onLetGo } = options;
  const [at] = useState(() => new Animated.Value(page));
  const host = useRef<View>(null);
  const from = useRef(page);
  const along = useTowardsEnd(1);
  const letGoAt = useGlide(at, options);
  useDragGuard(host);

  const under = (travel: number) => heldBack(from.current - (along * travel) / stride, reach);
  const handlers = useFinger({
    grab: () => {
      from.current = page;
      at.stopAnimation((stood) => {
        from.current = stood;
      });
    },
    drag: ({ dx }) => at.setValue(under(dx)),
    drop: ({ dx, vx }) => {
      const next = within(landing(page, under(dx + vx * CARRIED_MS)), reach);
      letGoAt(next);
      if (next !== page) {
        onLetGo(next);
      }
    },
  });

  return { at, host, handlers };
}
