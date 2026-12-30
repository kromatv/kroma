import { useEffect, useRef, useState } from 'react';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';

const RESTS_AFTER_MS = 160;

interface Left {
  offset: number;
  /** The item that had the focus when the strip was last looked at. Null for one it has just come
   *  back to. */
  from: number | null;
  asked: number | undefined;
  moving: boolean;
}

interface HandTravelOptions {
  /** The item that has the focus. */
  focused: number;
  /** Whether that item is whole on screen with the strip at `offset`. */
  shows: (offset: number) => boolean;
  /** Another value gives the strip back to the focus. */
  asked?: number;
  /** A hand takes the strip, and has not since the last time it rested. */
  onTake?: () => void;
}

type Focus = Pick<Left, 'from' | 'asked'>;

/** What is left of a hand's travel once the focus is at `from`. */
function follow(left: Left | null, { from, asked }: Focus, stays: (offset: number) => boolean) {
  if (!left || left.asked !== asked) {
    return null;
  }
  if (left.moving || left.from === from) {
    return left;
  }
  return stays(left.offset) ? { ...left, from } : null;
}

const rested = (left: Left | null) => left && { ...left, moving: false };

const enteredAgain = (left: Left | null) => left && { ...left, from: null };

export interface HandTravel {
  /** Where a hand left the strip, or null while the focus places it. */
  offset: number | null;
  onTravel: (offset: number) => void;
  /** The focus came back to the strip, maybe on the item it was on before. */
  onEnter: () => void;
  /** Gives the strip back to the focus. */
  release: () => void;
}

/** Leaves a strip where a wheel or a finger took it, until the focus moves to an item that is not
 *  on screen there. For a `StripScroller`. */
export function useHandTravel(options: Readonly<HandTravelOptions>): HandTravel {
  const { focused, shows, asked, onTake } = options;
  const [left, setLeft] = useState<Left | null>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pointed = usePointerDriving();
  useEffect(() => () => clearTimeout(rest.current), []);

  const onTravel = useStableCallback((offset: number) => {
    if (!left?.moving) {
      onTake?.();
    }
    setLeft({ offset, from: focused, asked, moving: true });
    clearTimeout(rest.current);
    rest.current = setTimeout(() => setLeft(rested), RESTS_AFTER_MS);
  });
  const onEnter = () => setLeft(enteredAgain);
  const release = () => setLeft(null);

  const stays = (offset: number) => pointed() || shows(offset);
  const next = follow(left, { from: focused, asked }, stays);
  if (next !== left) {
    setLeft(next);
  }

  return { offset: left?.offset ?? null, onTravel, onEnter, release };
}
