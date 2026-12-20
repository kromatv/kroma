import {
  Box,
  radius as cornerRadius,
  NavPill,
  type NavPillOrientation,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { pressTab, type TabPress } from '#mobile/lib/tab-destinations';

const GLYPH = 24;

interface TabOptions {
  title?: string;
  tabBarIcon?: (props: { focused: boolean; color: string; size: number }) => ReactNode;
}

/** What a tab bar reads from the tab navigator: its routes, the one shown,
 *  each one's title and glyph, and how a press reaches it. */
export interface TabBarTabs extends TabPress {
  state: { index: number; routes: readonly { key: string; name: string }[] };
  descriptors: Readonly<Record<string, { options: TabOptions }>>;
}

type TabPillProps = TabBarTabs & { orientation?: NavPillOrientation };

// Null is the slide ending - nothing to feel there.
const feelCrossing = (label: string | null) => {
  if (label !== null) {
    void Haptics.selectionAsync();
  }
};

function tabItems({ state, descriptors, emitter, navigateToTab }: TabBarTabs) {
  return state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const focused = state.index === index;
    const onPress = () => pressTab({ emitter, navigateToTab }, { key: route.key, focused });
    return (
      <NavPill.Item
        key={route.key}
        // Handed the item's current ink so the colour travels with the lens.
        icon={(ink) => options.tabBarIcon?.({ focused, color: ink, size: GLYPH })}
        label={options.title ?? route.name}
        active={focused}
        onPress={onPress}
      />
    );
  });
}

/** The tabs as a capsule of icons over a shadow, laid in a row that spans
 *  its dock or in a column beside the page. */
export function TabPill({ orientation, ...bar }: Readonly<TabPillProps>) {
  const s = useStyles(sDefinition);
  return (
    // Unclipped wrapper: the pill itself clips the blur.
    <Box style={[s.shadow, orientation !== 'vertical' && s.span]}>
      <NavPill.Root
        size="sm"
        tone="neutral"
        labels="none"
        orientation={orientation}
        onPreview={feelCrossing}
      >
        {Platform.OS === 'ios' ? <NavPill.Backdrop amount={15} /> : null}
        {tabItems(bar)}
      </NavPill.Root>
    </Box>
  );
}

const sDefinition = styles({
  shadow: {
    radius: cornerRadius.pill,
    shadowColor: 'black',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  span: { self: 'stretch' },
});
