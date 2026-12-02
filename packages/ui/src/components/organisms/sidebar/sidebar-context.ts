import { createContext } from 'react';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field-shell';
import { partContext } from '#ui/lib/part-context';
import { ASIDE_WIDTH, iconsWidth, type SidebarRowSlots } from './sidebar-variants';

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

const [RootContext, useSidebarRoot] = partContext<SidebarState>('Sidebar.Root');

const [AsideContext, useSidebarAside] = partContext<SidebarAsideState>('Sidebar.Aside');

const [ItemContext, useSidebarItem] = partContext<SidebarRowSlots>('Sidebar.Item');

const FoldContext = createContext(false);

/** What the surrounding `<Sidebar.Root>` is showing, for a page beside it or a
 *  face inside it: `narrow` below a tablet, where the sidebar is a sheet and
 *  the page carries the trigger; `folded` to its icons; `width` the room its
 *  column takes beside the page, edge line included, 0 while it is a sheet or
 *  slid away; `toggle` does what the trigger does. */
interface SidebarView {
  open: boolean;
  narrow: boolean;
  folded: boolean;
  width: number;
  toggle: () => void;
}

function widthOf({ narrow, open, collapsible, size }: SidebarState): number {
  if (narrow) {
    return 0;
  }
  if (open || collapsible === 'none') {
    return ASIDE_WIDTH[size] + 1;
  }
  return collapsible === 'icon' ? iconsWidth(size) + 1 : 0;
}

/** The sidebar as the page sees it: whether it is a sheet, folded or open, and
 *  how much of the room its column takes. */
function useSidebar(): SidebarView {
  const sidebar = useSidebarRoot('useSidebar');
  const { narrow, open, collapsible, toggle, toggleSheet } = sidebar;
  return {
    open,
    narrow,
    folded: !narrow && !open && collapsible === 'icon',
    width: widthOf(sidebar),
    toggle: narrow ? toggleSheet : toggle,
  };
}

export type {
  SidebarAsideState,
  SidebarCollapsible,
  SidebarOpenDetails,
  SidebarReason,
  SidebarSide,
  SidebarState,
  SidebarView,
};
export {
  AsideContext,
  FoldContext,
  ItemContext,
  RootContext,
  sidebarControl,
  useSidebar,
  useSidebarRoot,
  useSidebarAside,
  useSidebarItem,
};
