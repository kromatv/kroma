import type { TextDirection } from '@kromatv/i18n';
import { createContext, use } from 'react';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import { useDirection } from '#ui/lib/language/direction';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';
import { useSafeInsets } from '#ui/lib/layout/safe-insets';
import {
  ASIDE_WIDTH,
  iconsWidth,
  RAIL_WIDTH,
  type SidebarFold,
  type SidebarRowSlots,
} from './sidebar-variants';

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
 *  its icons, fold it to a rail of its icons with each name under its glyph, or
 *  nothing at all. */
type SidebarCollapsible = 'offcanvas' | 'icon' | 'rail' | 'none';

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
  rail: boolean;
  sheet: boolean;
}

const FULL: SidebarAsideState = { icons: false, rail: false, sheet: false };
const ICONS: SidebarAsideState = { icons: true, rail: false, sheet: false };
const RAIL: SidebarAsideState = { icons: true, rail: true, sheet: false };
const SHEET: SidebarAsideState = { icons: false, rail: false, sheet: true };

const FOLDED: Record<SidebarCollapsible, SidebarAsideState | null> = {
  offcanvas: null,
  icon: ICONS,
  rail: RAIL,
  none: FULL,
};

function lookOf({
  narrow,
  open,
  collapsible,
}: Pick<SidebarState, 'narrow' | 'open' | 'collapsible'>): SidebarAsideState | null {
  if (narrow) {
    return SHEET;
  }
  return open ? FULL : FOLDED[collapsible];
}

function foldOf({ icons, rail }: SidebarAsideState): SidebarFold {
  if (rail) {
    return 'rail';
  }
  return icons ? 'icons' : 'none';
}

const COLUMN_WIDTH: Record<SidebarFold, (size: ControlSize) => number> = {
  none: (size) => ASIDE_WIDTH[size],
  icons: iconsWidth,
  rail: (size) => RAIL_WIDTH[size],
};

const columnWidth = (look: SidebarAsideState, size: ControlSize) =>
  COLUMN_WIDTH[foldOf(look)](size);

const standsLeft = (side: SidebarSide, direction: TextDirection) =>
  (side === 'start') === (direction === 'ltr');

function useOuterInset(side: SidebarSide): number {
  const insets = useSafeInsets();
  return standsLeft(side, useDirection()) ? insets.left : insets.right;
}

const [RootContext, useSidebarRoot] = partContext<SidebarState>('Sidebar.Root');

const [AsideContext, useSidebarAside] = partContext<SidebarAsideState>('Sidebar.Aside');

const [ItemContext, useSidebarItem] = partContext<SidebarRowSlots>('Sidebar.Item');

const FoldContext = createContext(false);

/** What the surrounding `<Sidebar.Root>` is showing, for a page beside it or a
 *  face inside it: `narrow` below a tablet, where the sidebar is a sheet and
 *  the page carries the trigger; `folded` to its icons or its rail; `width` the
 *  room its column takes beside the page, edge line and the device's furniture
 *  it clears included, 0 while it is a sheet or slid away; `toggle` does what
 *  the trigger does. */
interface SidebarView {
  open: boolean;
  narrow: boolean;
  folded: boolean;
  width: number;
  toggle: () => void;
}

function widthOf(look: SidebarAsideState | null, size: ControlSize, inset: number): number {
  if (look === null || look.sheet) {
    return 0;
  }
  return columnWidth(look, size) + 1 + inset;
}

/** The room the sidebar's column takes beside the page, 0 where no sidebar stands. */
function useSidebarWidth(): number {
  const sidebar = use(RootContext);
  const inset = useOuterInset(sidebar?.side ?? 'start');
  return sidebar === null ? 0 : widthOf(lookOf(sidebar), sidebar.size, inset);
}

/** The sidebar as the page sees it: whether it is a sheet, folded or open, and
 *  how much of the room its column takes. */
function useSidebar(): SidebarView {
  const sidebar = useSidebarRoot('useSidebar');
  const width = useSidebarWidth();
  const { narrow, open, toggle, toggleSheet } = sidebar;
  const look = lookOf(sidebar);
  return {
    open,
    narrow,
    folded: look?.icons === true,
    width,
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
  columnWidth,
  FoldContext,
  foldOf,
  ItemContext,
  lookOf,
  RootContext,
  SHEET,
  sidebarControl,
  standsLeft,
  useOuterInset,
  useSidebar,
  useSidebarWidth,
  useSidebarRoot,
  useSidebarAside,
  useSidebarItem,
};
