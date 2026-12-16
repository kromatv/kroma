import { type RefObject, useEffect, useEffectEvent } from 'react';
import { webDocument } from '#ui/lib/dom/dom';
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
  const escape = useEffectEvent(() => onEscape?.());
  const listening = onEscape !== null;
  useEffect(() => {
    const document = webDocument();
    if (!document || !listening) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !holds(within, event.target)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      armEscapeGuard();
      escape();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [within, listening]);
}
