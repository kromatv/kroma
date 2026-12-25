import type { RefObject } from 'react';
import { useCapturedKeys } from '#ui/lib/keys/captured-keys.hook';
import { armEscapeGuard } from '#ui/lib/keys/escape-guard';

function holds(within: RefObject<unknown>, target: EventTarget | null): boolean {
  const node = within.current;
  return node instanceof Node && target instanceof Node && node.contains(target);
}

/**
 * Calls `onEscape` on Escape pressed while the focus is inside `within`, before
 * the focused element hears it: a text entry keeps its keys to itself. A modal
 * underneath does not close on the same press. Null listens to nothing.
 * Browser targets only.
 */
export function useEscapeKey(within: RefObject<unknown>, onEscape: (() => void) | null): void {
  useCapturedKeys(
    (event) => {
      if (event.key !== 'Escape' || !holds(within, event.target)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      armEscapeGuard();
      onEscape?.();
    },
    { listening: onEscape !== null },
  );
}
