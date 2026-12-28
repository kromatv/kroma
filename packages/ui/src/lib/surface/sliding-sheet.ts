import type { ReactNode } from 'react';

export interface SlidingSheetProps {
  open: boolean;
  /** Names the sheet to assistive tech, and heads it where `header` is empty. */
  title: string;
  /** What stands above the content, in place of the title. Nothing in it is
   *  pressable. */
  header: ReactNode;
  /** The way back to the content before this one, for the sheet to draw ahead
   *  of its head. */
  onBack?: () => void;
  /** The sheet was slid away, or left by the system's own way back. */
  onClose: () => void;
  /** Nothing of a sheet closed by `open` is left on screen, so another surface
   *  can open. */
  onGone: () => void;
  children: ReactNode;
}
