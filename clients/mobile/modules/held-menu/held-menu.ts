import { requireNativeView } from 'expo';
import type { ComponentType, ReactNode } from 'react';
import type { ColorValue, NativeSyntheticEvent } from 'react-native';

/** One line of a held view's menu, its glyph an SF Symbol. */
export interface HeldAction {
  id: string;
  label: string;
  symbol: string;
}

/** The actions between two lines of the menu, side by side in a `row`. */
export interface HeldGroup {
  row: boolean;
  actions: readonly HeldAction[];
}

interface HeldMenuProps {
  fill: ColorValue;
  corner: number;
  onHold: () => void;
  children: ReactNode;
}

interface HeldMenuItemsProps {
  groups: readonly HeldGroup[];
  onPick: (event: NativeSyntheticEvent<{ id: string }>) => void;
}

/** A view iOS lifts into its context menu, with its haptic, on `fill` and cut to
 *  `corner`. `onHold` asks for the `HeldMenuItems` to draw inside it: until they
 *  are, the menu waits for them. */
export const HeldMenu: ComponentType<HeldMenuProps> = requireNativeView('HeldMenu', 'HeldMenuView');

/** What the menu of the `HeldMenu` around it lists. Draws nothing itself. */
export const HeldMenuItems: ComponentType<HeldMenuItemsProps> = requireNativeView(
  'HeldMenu',
  'HeldMenuItemsView',
);
