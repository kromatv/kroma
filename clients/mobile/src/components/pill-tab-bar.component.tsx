import { Box, styles } from '@kromatv/ui/kit';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CastMiniBar } from '#mobile/components/cast/cast-mini-bar.component';
import { type TabBarTabs, TabPill } from '#mobile/components/tab-pill.component';

export function PillTabBar(props: Readonly<TabBarTabs>) {
  const insets = useSafeAreaInsets();
  return (
    <Box pointerEvents="box-none" style={[s.dock, { bottom: insets.bottom + 8 }]}>
      {/* Renders nothing when not casting. */}
      <CastMiniBar />
      <TabPill {...props} />
    </Box>
  );
}

const s = styles({
  dock: { absolute: true, end: 0, start: 0, px: 12 },
});
