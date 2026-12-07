import type { FocusNavHandlers } from '@kromatv/ui/kit';
import { type RefObject, useMemo } from 'react';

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
