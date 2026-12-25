import type { PinStep } from '@kromatv/core';

/** What the profile lock page shows: its menu while `step` is null, a code to
 *  type otherwise. */
export interface LockView {
  step: PinStep | null;
  pin: string;
  error: string | null;
  saved: boolean;
}

export type NextView = (view: LockView) => LockView;

export const LOCK_MENU: LockView = { step: null, pin: '', error: null, saved: false };

export const showSaved: NextView = () => ({ ...LOCK_MENU, saved: true });

export const showFailure =
  (error: string): NextView =>
  () => ({ ...LOCK_MENU, error });

/** Asks for the same code again. */
export const askAgain =
  (error: string): NextView =>
  (view) => ({ ...view, pin: '', error });
