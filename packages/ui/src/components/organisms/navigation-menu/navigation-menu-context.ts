import { createContext, type RefObject } from 'react';
import type { View } from 'react-native';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

const navigationMenuControl = defineControl('navigation-menu', {
  state: { value: '' },
  actions: {
    toggle: ({ value }, item: string) => ({ value: value === item ? '' : item }),
    open: (_now, item: string) => ({ value: item }),
  },
  reasons: ['hover', 'outside', 'escape', 'back', 'link'],
});

/** Why a panel opened or closed: `toggle` is a press of its trigger, `open`
 *  the remote's Down on it, `hover` the pointer moving onto another trigger
 *  while a panel is open, `link` a press of one of its links, and `back` the
 *  remote's Back button. */
type NavigationMenuReason = ReasonOf<typeof navigationMenuControl>;

type NavigationMenuValueDetails = ChangeDetails<NavigationMenuReason>;

type NavigationMenuState = Pick<
  ControlOf<typeof navigationMenuControl>,
  'value' | 'setValue' | 'toggle' | 'open'
> & { size: ControlSize };

interface NavigationMenuItemState {
  value: string;
  open: boolean;
  anchor: RefObject<View | null>;
}

const [RootContext, useNavigationMenu] = partContext<NavigationMenuState>('NavigationMenu.Root');

const [ItemContext, useNavigationMenuItem] =
  partContext<NavigationMenuItemState>('NavigationMenu.Item');

const PanelContext = createContext(false);

export type {
  NavigationMenuItemState,
  NavigationMenuReason,
  NavigationMenuState,
  NavigationMenuValueDetails,
};
export {
  ItemContext,
  navigationMenuControl,
  PanelContext,
  RootContext,
  useNavigationMenu,
  useNavigationMenuItem,
};
