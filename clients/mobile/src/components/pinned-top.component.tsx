import { Box, styles, Text, useStyles, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type BarFade, faded } from '#mobile/lib/bar-fade';
import { useGutters } from '#mobile/lib/layout';
import { groundAt, type } from '#mobile/lib/theme';

const BAR = 52;
const TAIL = 24;
const STOPS = [0, 0.7, 1] as const;

/** How far down a tab the top that stays reaches, the status bar included. */
export function usePinnedRoom(): number {
  return useSafeAreaInsets().top + BAR;
}

function Veil() {
  const scope = useStyleScope();
  useThemeVersion();

  return (
    <LinearGradient
      colors={[groundAt(scope, 1), groundAt(scope, 0.96), groundAt(scope, 0)]}
      locations={STOPS}
      style={StyleSheet.absoluteFill}
    />
  );
}

export type PinnedTopProps = Readonly<{ fade: BarFade }> &
  (
    | Readonly<{ title: string; children?: never }>
    | Readonly<{ title?: never; children: ReactNode }>
  );

/** The top of a tab, which stays while the tab scrolls under it: `children`
 *  all along, or the tab's `title` once the page's own has scrolled away. The
 *  page's ground comes in behind it with the scroll. */
export function PinnedTop({ fade, title, children }: PinnedTopProps) {
  const s = useStyles(sDefinition);
  const { top } = useSafeAreaInsets();
  const gutters = useGutters();
  const shown = useAnimatedStyle(() => ({ opacity: faded(fade) }));

  return (
    <Box pointerEvents="box-none" style={s.top}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { bottom: -TAIL }, shown]}
      >
        <Veil />
      </Animated.View>
      <Box pointerEvents="box-none" style={[s.bar, gutters.style, { marginTop: top }]}>
        {children ?? (
          <Animated.View pointerEvents="none" style={shown}>
            <Text lines={1} style={s.title}>
              {title}
            </Text>
          </Animated.View>
        )}
      </Box>
    </Box>
  );
}

const sDefinition = styles({
  top: { absolute: true, top: 0, start: 0, end: 0, z: 2 },
  bar: { h: BAR, justify: 'center' },
  title: { ...type.section, textAlign: 'center' },
});
