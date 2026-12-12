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
import {
  type EdgeInsets,
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { CastMiniBar } from '#mobile/components/cast/cast-mini-bar.component';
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

function PageRoom({ children }: Readonly<{ children: ReactNode }>) {
  const { width } = useSidebar();
  const insets = useSafeAreaInsets();
  const direction = useDirection();
  const startEdge = direction === 'rtl' ? 'right' : 'left';
  const room = useMemo(
    () => besideNav(insets, width > 0 ? startEdge : null),
    [insets, width, startEdge],
  );
  return (
    <NavBesideContext value={width}>
      <SafeAreaInsetsContext value={room}>{children}</SafeAreaInsetsContext>
    </NavBesideContext>
  );
}

function CastDock() {
  const s = useStyles(sDefinition);
  const { narrow, width } = useSidebar();
  const insets = useSafeAreaInsets();
  if (narrow) {
    return null;
  }
  return (
    <Box pointerEvents="box-none" style={s.dock} start={width} bottom={insets.bottom + spacing.sm}>
      <Box style={s.bar}>
        <CastMiniBar />
      </Box>
    </Box>
  );
}

/** Where the tabs live: beside the sidebar at a regular width, a rail of
 *  icons up to a laptop's width and the whole column past it, and under the
 *  pill tab bar on a phone. The pages inside lay out in the room the sidebar
 *  leaves them, and the cast mini bar floats over their foot where no tab bar
 *  carries it. */
export function TabsRoom({ children }: Readonly<{ children: ReactNode }>) {
  const open = OPEN_AT.has(useBreakpoint());
  return (
    <Sidebar.Root collapsible="rail" open={open} size="sm">
      <PageRoom>{children}</PageRoom>
      <CastDock />
    </Sidebar.Root>
  );
}

const sDefinition = styles({
  dock: { absolute: true, end: 0, align: 'center' },
  bar: { w: '100%', maxW: CAST_DOCK_W },
});
