import { Box, styles, useDirection, useStyles } from '@kromatv/ui/kit';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type TabBarTabs, TabPill } from '#mobile/components/tab-pill.component';
import { logicalSide, useBarColumn } from '#mobile/lib/bar-column';

/** The tabs standing in the column where the system stacks its bars beside
 *  the screen, at its foot, where the bars from the bottom of the screen go.
 *  Nothing where the screen has no such column. */
export function SideTabBar(tabs: Readonly<TabBarTabs>) {
  const s = useStyles(sDefinition);
  const insets = useSafeAreaInsets();
  const direction = useDirection();
  const column = useBarColumn();
  if (column === null) {
    return null;
  }
  const side = logicalSide(column.edge, direction);
  return (
    <Box
      pointerEvents="box-none"
      style={[s.dock, side === 'start' ? s.start : s.end]}
      w={column.width}
      bottom={insets.bottom + 8}
    >
      <TabPill {...tabs} orientation="vertical" />
    </Box>
  );
}

const sDefinition = styles({
  dock: { absolute: true, align: 'center' },
  start: { start: 0 },
  end: { end: 0 },
});
