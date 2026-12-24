import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { type BarFade, faded } from '#mobile/lib/bar-fade';

/** The page's ground behind a clear bar, drawn in as the page scrolls. */
export function BarGround({ height, fade }: Readonly<{ height: number; fade: BarFade }>) {
  const s = useStyles(sDefinition);
  const shown = useAnimatedStyle(() => ({ opacity: faded(fade) }));

  return (
    <Animated.View pointerEvents="none" style={[ground.bar, { height }, shown]}>
      <Box style={s.ground} />
    </Animated.View>
  );
}

const ground = StyleSheet.create({ bar: { position: 'absolute', top: 0, left: 0, right: 0 } });

const sDefinition = styles({ ground: { flex: true, bg: 'bg' } });
