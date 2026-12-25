import type { FocusNavHandlers } from '@kromatv/ui/kit';
import { type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

/** The Back a screen binds while a held OK can open a sheet over it: the
 * screen's own, answering "not handled" while the sheet is up so the sheet's
 * Back closes it first. Unbound where the screen binds none, so on a first
 * screen the television keeps the press and leaves the app. */
export function useSheetBack(
  shown: RefObject<boolean>,
  onBack: FocusNavHandlers['onBack'],
): FocusNavHandlers['onBack'] {
  return useMemo(() => onBack && (() => (shown.current ? false : onBack())), [shown, onBack]);
}

/** The sheet a held OK slides in over a tile. `open` goes to the tile's
 * `onLongPress` with what it was held on, `held` keeps that while the sheet
 * slides out, and `onBack` closes the sheet before the screen. */
export function useHeldSheet<T extends object>(onBack: FocusNavHandlers['onBack']) {
  const [held, setHeld] = useState<T | null>(null);
  const [opened, setOpened] = useState(false);
  const shown = useRef(false);
  useLayoutEffect(() => {
    shown.current = opened;
  });
  const open = useCallback((next: T) => {
    setHeld(next);
    setOpened(true);
  }, []);
  const close = useCallback(() => setOpened(false), []);
  return { held, opened, open, close, onBack: useSheetBack(shown, onBack) };
}
