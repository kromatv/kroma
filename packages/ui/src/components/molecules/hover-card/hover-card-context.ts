import { type RefObject, useCallback, useEffect, useRef } from 'react';
import type { View } from 'react-native';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import { partContext } from '#ui/lib/parts/part-context';

const hoverCardControl = defineControl('hover-card', {
  state: { open: false },
  options: { openDelay: 700, closeDelay: 300 },
  reasons: ['hover', 'focus', 'escape'],
});

/** Why the card opened or closed: `hover` is the pointer coming to rest on the
 *  trigger or leaving it and the card, `focus` the trigger taking or losing the
 *  focus, and `set` a setter called without a reason. */
type HoverCardOpenReason = ReasonOf<typeof hoverCardControl>;

type HoverCardOpenDetails = ChangeDetails<HoverCardOpenReason>;

type Moved = 'hover' | 'focus';

interface HoverCardState {
  open: boolean;
  anchor: RefObject<View | null>;
  openSoon: (reason: Moved) => void;
  closeSoon: (reason: Moved) => void;
  stay: () => void;
}

const [HoverCardContext, useHoverCard] = partContext<HoverCardState>('HoverCard.Root');

interface Delays {
  openDelay: number;
  closeDelay: number;
}

type SetOpen = ControlOf<typeof hoverCardControl>['setOpen'];

function useTimer() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = null;
  }, []);
  const start = useCallback(
    (run: () => void, delay: number) => {
      stop();
      timer.current = setTimeout(() => {
        timer.current = null;
        run();
      }, delay);
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return { start, stop };
}

function useDelayedOpen(setOpen: SetOpen, { openDelay, closeDelay }: Delays) {
  const { start, stop } = useTimer();
  const openSoon = useCallback(
    (reason: Moved) => start(() => setOpen(true, reason), openDelay),
    [start, setOpen, openDelay],
  );
  const closeSoon = useCallback(
    (reason: Moved) => start(() => setOpen(false, reason), closeDelay),
    [start, setOpen, closeDelay],
  );
  return { openSoon, closeSoon, stay: stop };
}

export type { HoverCardOpenDetails, HoverCardOpenReason, HoverCardState };
export { HoverCardContext, hoverCardControl, useDelayedOpen, useHoverCard };
