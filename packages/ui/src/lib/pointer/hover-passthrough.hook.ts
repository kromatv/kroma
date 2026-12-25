import { useRef } from 'react';
import { WEB } from '../platform';

// react-native-web's <Pressable> ends the hover of every ancestor Pressable, so a card would go
// dark when the pointer reaches a control inside it.
const LOCK = 'react-gui:hover:lock';
const UNLOCK = 'react-gui:hover:unlock';

type Host = { addEventListener?: unknown; removeEventListener?: unknown } | null;

function stop(event: Event) {
  event.stopPropagation();
}

/**
 * Keep this control's hover from cancelling its ancestors'. Returns a ref to put
 * on the host: a CALLBACK ref, not an effect, because <Focusable> swaps its host
 * element when it is disabled, and an effect keyed on the ref object would bind
 * once to whatever the first commit happened to hold.
 *
 * Web-only, and inert everywhere else: React Native has no such event.
 */
export function useHoverPassthrough<T>(): (node: T | null) => void {
  const bound = useRef<EventTarget | null>(null);
  return (node: T | null) => {
    const previous = bound.current;
    if (previous) {
      previous.removeEventListener(LOCK, stop);
      previous.removeEventListener(UNLOCK, stop);
      bound.current = null;
    }
    if (!WEB) {
      return;
    }
    const host = node as Host;
    if (!host || typeof host.addEventListener !== 'function') {
      return;
    }
    const target = host as unknown as EventTarget;
    target.addEventListener(LOCK, stop);
    target.addEventListener(UNLOCK, stop);
    bound.current = target;
  };
}
