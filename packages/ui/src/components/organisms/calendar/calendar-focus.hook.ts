import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { View } from 'react-native';
import type { FocusHandle } from '#ui/components/atoms/focusable';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';

interface DayTarget {
  handle: RefObject<FocusHandle | null>;
  view: RefObject<View | null>;
}

/** Where each day of the grid can be focused from, and the focus a key asked
 *  for, moved once the day it names has rendered: a page the key turned mounts
 *  its days in the same commit. The navigator moves it inside a focus scope,
 *  the document outside one. */
function useCalendarFocus() {
  const scoped = useInsideFocusScope();
  const targets = useRef(new Map<string, DayTarget>());
  const pending = useRef<string | null>(null);
  const register = useStableCallback(
    (date: string, handle: DayTarget['handle'], view: DayTarget['view']) => {
      const target = { handle, view };
      targets.current.set(date, target);
      return () => {
        if (targets.current.get(date) === target) {
          targets.current.delete(date);
        }
      };
    },
  );
  useLayoutEffect(() => {
    const date = pending.current;
    pending.current = null;
    const target = date === null ? undefined : targets.current.get(date);
    if (scoped) {
      target?.handle.current?.focus();
    } else {
      target?.view.current?.focus();
    }
  });
  const focusLater = useStableCallback((date: string) => {
    pending.current = date;
  });
  return { register, focusLater };
}

export { useCalendarFocus };
