import {
  Box,
  Sidebar,
  styles,
  useBreakpoint,
  useDirection,
  useSidebar,
  useStyles,
} from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import { Platform } from 'react-native';
import {
  type EdgeInsets,
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { CastMiniBar } from '#mobile/components/cast/cast-mini-bar.component';
import {
  type BarColumn,
  BarColumnContext,
  barColumnOf,
  roomBeside,
  useBarColumn,
} from '#mobile/lib/bar-column';
import { NavBesideContext } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

const CAST_DOCK_W = 480;

const OPEN_AT: ReadonlySet<string> = new Set(['lg', 'tv']);

function besideNav(insets: EdgeInsets, edge: 'left' | 'right' | null): EdgeInsets {
  if (edge === null) {
    return insets;
  }
  return { ...insets, [edge]: 0 };
}

function navEdge(width: number, column: BarColumn | null, startEdge: 'left' | 'right') {
  if (column !== null) {
    return column.edge;
  }
  return width === 0 ? null : startEdge;
}

function useInsetBarColumn(): BarColumn | null {
  const { left, right } = useSafeAreaInsets();
  return useMemo(() => barColumnOf({ left, right }, Platform.OS), [left, right]);
}

function PageRoom({ children }: Readonly<{ children: ReactNode }>) {
  const { width } = useSidebar();
  const column = useBarColumn();
  const insets = useSafeAreaInsets();
  const direction = useDirection();
  const edge = navEdge(width, column, direction === 'rtl' ? 'right' : 'left');
  const room = useMemo(() => besideNav(insets, edge), [insets, edge]);
  const beside = roomBeside(width, column, direction);
  return (
    <NavBesideContext value={beside.start + beside.end}>
      <SafeAreaInsetsContext value={room}>{children}</SafeAreaInsetsContext>
    </NavBesideContext>
  );
}

function CastDock() {
  const s = useStyles(sDefinition);
  const { narrow, width } = useSidebar();
  const column = useBarColumn();
  const insets = useSafeAreaInsets();
  const room = roomBeside(width, column, useDirection());
  if (narrow && column === null) {
    return null;
  }
  return (
    <Box
      pointerEvents="box-none"
      style={s.dock}
      start={room.start}
      end={room.end}
      bottom={insets.bottom + spacing.sm}
    >
      <Box style={s.bar}>
        <CastMiniBar />
      </Box>
    </Box>
  );
}

/** Where the tabs live: beside the sidebar at a regular width, a rail of
 *  icons up to a laptop's width and the whole column past it, under the pill
 *  tab bar on a phone, and in the column where the system stacks its bars
 *  where the screen has one, as a foldable iPhone does. The pages inside lay
 *  out in the room the navigation leaves them, and the cast mini bar floats
 *  over their foot where no tab bar carries it. */
export function TabsRoom({ children }: Readonly<{ children: ReactNode }>) {
  const open = OPEN_AT.has(useBreakpoint());
  const column = useInsetBarColumn();
  return (
    <BarColumnContext value={column}>
      <Sidebar.Root
        collapsible={column === null ? 'rail' : 'offcanvas'}
        open={open && column === null}
        size="sm"
      >
        <PageRoom>{children}</PageRoom>
        <CastDock />
      </Sidebar.Root>
    </BarColumnContext>
  );
}

const sDefinition = styles({
  dock: { absolute: true, align: 'center' },
  bar: { w: '100%', maxW: CAST_DOCK_W },
});
