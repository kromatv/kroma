import type { ComponentType, ReactNode } from 'react';
import type { IconName } from '#ui/components/atoms/icon';

/** One line of a menu the system draws. */
export interface HeldLine {
  id: string;
  label: string;
  icon: IconName | undefined;
  danger: boolean;
  disabled: boolean;
  /** Ticked: the line's choice is the one held. */
  checked: boolean;
  /** Picked without closing the menu, as one of several choices is. */
  stays: boolean;
  /** The menu the line opens; empty on a line that acts. */
  groups: readonly HeldGroup[];
}

/** The lines between two rules of the menu, under their heading. */
export interface HeldGroup {
  label: string | undefined;
  /** Side by side, each its glyph over its name. */
  row: boolean;
  lines: readonly HeldLine[];
}

/** What the system lifts a region on: a `card` of the list it stands in, the
 *  ground of its `page`, or nothing, for one that is `bare`. */
export type HeldLift = 'card' | 'page' | 'bare';

export interface HeldAreaProps {
  lift: HeldLift;
  /** The region is being held: the menu waits for its `Lines`. */
  onHold: () => void;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export interface HeldLinesProps {
  groups: readonly HeldGroup[];
  onPick: (id: string) => void;
}

/** The system's own menu for what a finger holds. `Area` draws the region the
 *  system lifts, and `Lines`, written inside it once it is held, says what the
 *  menu lists. */
export interface HeldMenuBackend {
  Area: ComponentType<HeldAreaProps>;
  Lines: ComponentType<HeldLinesProps>;
  /** How long a finger stays down before the lift begins and the press is no
   *  longer a tap, in milliseconds. */
  delay: number;
}
