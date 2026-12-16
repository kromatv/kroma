import { type ReactNode, useMemo, useState } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { styles, useBreakpoint } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { breakpoint } from '#ui/core/tokens';
import { useControl } from '#ui/lib/control';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { sortParts } from '#ui/lib/parts/parts';
import { Aside, Footer, Header, Panel } from './sidebar-aside.component';
import {
  RootContext,
  type SidebarCollapsible,
  type SidebarOpenDetails,
  type SidebarSide,
  type SidebarState,
  sidebarControl,
} from './sidebar-context';
import { Actions, Hint, Label, Leading, Trailing } from './sidebar-faces.component';
import { Group, GroupLabel } from './sidebar-group.component';
import { Item } from './sidebar-item.component';
import { Submenu } from './sidebar-submenu.component';
import { Handle, Trigger } from './sidebar-trigger.component';

const sDefinition = styles({
  room: { flex: 1, minH: 0, minW: 0 },
  frame: { row: true, flex: 1, minH: 0, minW: 0 },
  page: { flex: 1, minH: 0, minW: 0 },
});

interface SidebarRootProps {
  /** Present: you own it. Whether the sidebar stands open beside the page in a
   *  wide room; `collapsible` says what closed means. */
  open?: boolean;
  /** Where the sidebar starts in a wide room, open by default. */
  defaultOpen?: boolean;
  /** `details.reason` says what opened or closed it; `details.cancel()` keeps
   *  it as it was. */
  onOpenChange?: (open: boolean, details: SidebarOpenDetails) => void;
  /** Present: you own it. Whether the sheet a narrow room opens the sidebar in
   *  is showing. */
  sheetOpen?: boolean;
  defaultSheetOpen?: boolean;
  onSheetOpenChange?: (open: boolean, details: SidebarOpenDetails) => void;
  /** What closing does in a wide room: `offcanvas` (the default) slides the
   *  column away, `icon` folds it to its icons, `none` keeps it. */
  collapsible?: SidebarCollapsible;
  /** The edge of the room it stands on, `start` by default, and the edge its
   *  sheet slides in from. */
  side?: SidebarSide;
  /** The control shell's size, defaulting to the app's. */
  size?: ControlSize;
  /** A <Sidebar.Aside>, and the page beside it. Only a DIRECT Aside stands beside
   *  the page; everything else is the page, one column for the remote. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function useNarrow() {
  const guess = useBreakpoint() === 'base';
  const [width, setWidth] = useState<number | null>(null);
  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  return { narrow: width === null ? guess : width < breakpoint.md, measure };
}

interface StateInput {
  collapsible: SidebarCollapsible;
  side: SidebarSide;
  size: ControlSize | undefined;
  pairs: Pick<
    SidebarRootProps,
    'open' | 'defaultOpen' | 'onOpenChange' | 'sheetOpen' | 'defaultSheetOpen' | 'onSheetOpenChange'
  >;
}

function useSidebarState({ collapsible, side, size, pairs }: StateInput) {
  const [control] = useControl(sidebarControl, pairs);
  const { open, sheetOpen, setOpen, setSheetOpen, toggle, toggleSheet } = control;
  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  const { narrow, measure } = useNarrow();
  const state = useMemo<SidebarState>(
    () => ({
      open,
      sheetOpen,
      setOpen,
      setSheetOpen,
      toggle,
      toggleSheet,
      collapsible,
      side,
      size: shell,
      narrow,
    }),
    [open, sheetOpen, setOpen, setSheetOpen, toggle, toggleSheet, collapsible, side, shell, narrow],
  );
  return { state, measure };
}

function Root({
  collapsible = 'offcanvas',
  side = 'start',
  size,
  children,
  style,
  ...pairs
}: Readonly<SidebarRootProps>) {
  const s = useStyles(sDefinition);
  const { state, measure } = useSidebarState({ collapsible, side, size, pairs });
  const [asides, page] = sortParts(children, Aside);
  return (
    <RootContext value={state}>
      <Box style={[s.room, style]} onLayout={measure}>
        <FocusRegion style={s.frame}>
          {side === 'start' ? asides : null}
          <FocusColumn style={s.page}>{page}</FocusColumn>
          {side === 'end' ? asides : null}
        </FocusRegion>
      </Box>
    </RootContext>
  );
}

/**
 * A column of navigation beside the page: a header, groups of rows that fold
 * open, and a footer. It folds to its icons or slides away in a wide room, and
 * opens as a sheet in a narrow one.
 *
 * ```tsx
 * <Sidebar.Root collapsible="icon">
 *   <Sidebar.Aside>
 *     <Sidebar.Panel>
 *       <Sidebar.Group>
 *         <Sidebar.GroupLabel>Platform</Sidebar.GroupLabel>
 *         <Sidebar.Item icon="home" current onPress={openHome}>Home</Sidebar.Item>
 *       </Sidebar.Group>
 *     </Sidebar.Panel>
 *   </Sidebar.Aside>
 *   <Sidebar.Trigger />
 * </Sidebar.Root>
 * ```
 */
const Sidebar = {
  Root,
  Aside,
  Header,
  Panel,
  Footer,
  Handle,
  Trigger,
  Group,
  GroupLabel,
  Actions,
  Item,
  Leading,
  Label,
  Hint,
  Trailing,
  Submenu,
};

export type { SidebarAsideProps } from './sidebar-aside.component';
export type {
  SidebarCollapsible,
  SidebarOpenDetails,
  SidebarReason,
  SidebarSide,
  SidebarView,
} from './sidebar-context';
export { useSidebar } from './sidebar-context';
export type { SidebarGroupProps } from './sidebar-group.component';
export type { SidebarItemProps } from './sidebar-item.component';
export type { SidebarSubmenuProps } from './sidebar-submenu.component';
export type { SidebarTriggerProps } from './sidebar-trigger.component';
export type { SidebarRootProps };
export { Sidebar };
