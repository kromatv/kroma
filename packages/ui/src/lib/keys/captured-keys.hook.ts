import { useEffect, useEffectEvent } from 'react';
import { webDocument } from '../dom/dom';

/** Hears every key pressed on the page while `listening`, on the capture phase:
 *  before the element that holds the focus. Browser targets only. */
export function useCapturedKeys(
  onKey: (event: KeyboardEvent) => void,
  { listening }: Readonly<{ listening: boolean }>,
): void {
  const heard = useEffectEvent(onKey);
  useEffect(() => {
    const document = webDocument();
    if (!document || !listening) {
      return undefined;
    }
    document.addEventListener('keydown', heard, true);
    return () => document.removeEventListener('keydown', heard, true);
  }, [listening]);
}
