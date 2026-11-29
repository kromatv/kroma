import { createContext } from 'react';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field-shell';
import { partContext } from '#ui/lib/part-context';
import type { SidebarRowSlots } from './sidebar-variants';

const sidebarControl = defineControl('sidebar', {
  state: { open: true, sheetOpen: false },
  actions: {
    toggle: ({ open }) => ({ open: !open }),
    toggleSheet: ({ sheetOpen }) => ({ sheetOpen: !sheetOpen }),
  },
  reasons: ['handle', 'submenu', 'item', 'dismiss'],
});

/** Why the sidebar opened or closed: `toggle` and `toggleSheet` are a press of
 *  the trigger, `handle` a press of the strip along its edge, `submenu` a
 *  folded row asking for room to open its list, `item` a press of a row in the
 *  sheet, and `dismiss` the sheet closed by Back, Escape or a press outside. */
type SidebarReason = ReasonOf<typeof sidebarControl>;

type SidebarOpenDetails = ChangeDetails<SidebarReason>;

/** What `open={false}` does to the sidebar: slide it out of the way, fold it to
 *  its icons, or nothing at all. */
type SidebarCollapsible = 'offcanvas' | 'icon' | 'none';

/** The edge of the room the sidebar stands on. */
type SidebarSide = 'start' | 'end';

type SidebarState = Pick<
  ControlOf<typeof sidebarControl>,
  'open' | 'sheetOpen' | 'setOpen' | 'setSheetOpen' | 'toggle' | 'toggleSheet'
> & {
  collapsible: SidebarCollapsible;
  side: SidebarSide;
  size: ControlSize;
  narrow: boolean;
};

interface SidebarAsideState {
  icons: boolean;
  sheet: boolean;
}

const [RootContext, useSidebar] = partContext<SidebarState>('Sidebar.Root');

const [AsideContext, useSidebarAside] = partContext<SidebarAsideState>('Sidebar.Aside');

const [ItemContext, useSidebarItem] = partContext<SidebarRowSlots>('Sidebar.Item');

const FoldContext = createContext(false);

export type {
  SidebarAsideState,
  SidebarCollapsible,
  SidebarOpenDetails,
  SidebarReason,
  SidebarSide,
  SidebarState,
};
export {
  AsideContext,
  FoldContext,
  ItemContext,
  RootContext,
  sidebarControl,
  useSidebar,
  useSidebarAside,
  useSidebarItem,
};
