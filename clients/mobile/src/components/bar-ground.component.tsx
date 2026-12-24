import { useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { type BarFade, faded } from '#mobile/lib/bar-fade';
import { groundAt } from '#mobile/lib/theme';

const TAIL = 24;
const STOPS = [0, 0.7, 1] as const;

/** The page's ground behind the top that stays, `height` tall and thinning out
 *  under it, drawn in as the page scrolls. */
export function BarGround({ height, fade }: Readonly<{ height: number; fade: BarFade }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const shown = useAnimatedStyle(() => ({ opacity: faded(fade) }));

  return (
    <Animated.View pointerEvents="none" style={[ground.bar, { height: height + TAIL }, shown]}>
      <LinearGradient
        colors={[groundAt(scope, 1), groundAt(scope, 0.96), groundAt(scope, 0)]}
        locations={STOPS}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const ground = StyleSheet.create({ bar: { position: 'absolute', top: 0, left: 0, right: 0 } });
