import { requireNativeView } from 'expo';
import type { ComponentType, ReactNode } from 'react';
import type { ColorValue, NativeSyntheticEvent } from 'react-native';

/** One line of a held view's menu, its glyph an SF Symbol. */
export interface HeldAction {
  id: string;
  label: string;
  symbol?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  /** Picked without closing the menu. */
  stays?: boolean;
  /** The menu the line opens, in place of an action of its own. */
  groups?: readonly HeldGroup[];
}

/** The actions between two lines of the menu, under their `label`, or side by
 *  side in a `row`. */
export interface HeldGroup {
  label?: string;
  row?: boolean;
  actions: readonly HeldAction[];
}

interface HeldMenuProps {
  fill?: ColorValue;
  corner: number;
  rim: number;
  dark: boolean;
  onHold: () => void;
  onOpenChange?: (event: NativeSyntheticEvent<{ open: boolean }>) => void;
  children: ReactNode;
}

interface HeldMenuItemsProps {
  groups: readonly HeldGroup[];
  onPick: (event: NativeSyntheticEvent<{ id: string }>) => void;
}

/** A view iOS lifts into its context menu, on `fill`, `rim` points wider than
 *  the view on every side and cut to `corner`; with no `fill` it is lifted as it
 *  stands, without a shadow. The menu is `dark` or light whatever the phone
 *  wears, and the phone vibrates once as it opens. `onHold` asks for the
 *  `HeldMenuItems` to draw inside it: until they are, the menu waits for them. */
export const HeldMenu: ComponentType<HeldMenuProps> = requireNativeView('HeldMenu', 'HeldMenuView');

/** What the menu of the `HeldMenu` around it lists. Draws nothing itself. */
export const HeldMenuItems: ComponentType<HeldMenuItemsProps> = requireNativeView(
  'HeldMenu',
  'HeldMenuItemsView',
);
