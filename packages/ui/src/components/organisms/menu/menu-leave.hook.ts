import { useRef } from 'react';
import type { MenuDismissReason } from './menu-context';

type Dismiss = (reason: MenuDismissReason) => boolean;

/** Closes the menu, and holds what a picked row does until the sheet it was
 *  picked in is gone: a system presents nothing over a sheet on its way out. */
export function useLeave(onDismiss: Dismiss) {
  const leaving = useRef(false);
  const next = useRef<(() => void) | null>(null);
  return {
    dismiss: (reason: MenuDismissReason) => {
      leaving.current = onDismiss(reason);
    },
    after: (run: () => void) => {
      if (leaving.current) {
        next.current = run;
      } else {
        run();
      }
    },
    gone: () => {
      const run = next.current;
      leaving.current = false;
      next.current = null;
      run?.();
    },
  };
}
