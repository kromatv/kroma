import { useEffect } from 'react';
import { useInputGate } from '../input/input-gate';
import { useFocusEntry } from './focus-entry';

/** Runs when a screen mounts and when `resetKey` changes, never on a plain
 * redraw: the press that opened the screen cannot also fire the control focused
 * on it, and the screen decides again where focus opens. */
export function useNewScreen(resetKey: unknown): void {
  const { armPressGuard } = useInputGate();
  const { resetFocusEntry } = useFocusEntry();
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- resetKey is an intentional re-run trigger (a view switch re-focuses the first element); it is not read inside the effect.
  useEffect(() => {
    armPressGuard();
    resetFocusEntry();
  }, [resetKey, resetFocusEntry, armPressGuard]);
}
