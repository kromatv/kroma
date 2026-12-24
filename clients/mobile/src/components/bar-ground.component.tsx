import { Box, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { type BarFade, faded } from '#mobile/lib/bar-fade';
import { rampTo } from '#mobile/lib/ramp';
import { groundAt } from '#mobile/lib/theme';

const TAIL = 24;

/** The page's ground behind the top that stays, `height` tall and thinning out
 *  under it, drawn in as the page scrolls. */
export function BarGround({ height, fade }: Readonly<{ height: number; fade: BarFade }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const thinning = rampTo('bottom', [
    groundAt(scope, 1),
    `${groundAt(scope, 0.96)} 70%`,
    groundAt(scope, 0),
  ]);
  const shown = useAnimatedStyle(() => ({ opacity: faded(fade) }));

  return (
    <Animated.View pointerEvents="none" style={[ground.bar, { height: height + TAIL }, shown]}>
      <Box style={[thinning, StyleSheet.absoluteFill]} />
    </Animated.View>
  );
}

const ground = StyleSheet.create({ bar: { position: 'absolute', top: 0, left: 0, right: 0 } });
