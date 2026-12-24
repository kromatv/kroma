import { FrostFade } from '@kromatv/ui/kit';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { StyleSheet } from 'react-native';
import { type BarFade, faded } from '#mobile/lib/bar-fade';

/** What stands behind the top that stays, `height` tall: the page passes under
 *  it blurred, and comes back little by little below it. It is drawn in as the
 *  page scrolls. */
export function BarGround({ height, fade }: Readonly<{ height: number; fade: BarFade }>) {
  const shown = useAnimatedStyle(() => ({ opacity: faded(fade) }));

  return (
    <Animated.View pointerEvents="none" style={[ground.bar, shown]}>
      <FrostFade inset={height} />
    </Animated.View>
  );
}

const ground = StyleSheet.create({ bar: { position: 'absolute', top: 0, left: 0, right: 0 } });
