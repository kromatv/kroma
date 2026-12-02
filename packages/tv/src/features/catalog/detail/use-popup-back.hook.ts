import type { FocusNavHandlers } from '@kromatv/ui/kit';
import { useCallback, useRef } from 'react';

/** A screen's Back that leaves a popup open on the screen to close itself: it
 * answers "not handled" while `onPopupChange` last said one is open. */
export function usePopupBack(onBack: () => void): {
  onBack: NonNullable<FocusNavHandlers['onBack']>;
  onPopupChange: (open: boolean) => void;
} {
  const open = useRef(false);
  const onPopupChange = useCallback((next: boolean) => {
    open.current = next;
  }, []);
  const back = useCallback(() => (open.current ? false : onBack()), [onBack]);
  return { onBack: back, onPopupChange };
}
