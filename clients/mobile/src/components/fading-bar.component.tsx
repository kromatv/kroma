import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { NativeStackNavigationOptions } from 'expo-router';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { type BarFade, faded } from '#mobile/lib/bar-fade.hook';
import { type } from '#mobile/lib/theme';

const BUTTONS_ROOM = 144;

function BarTitle({ title, fade }: Readonly<{ title: string; fade: BarFade }>) {
  const s = useStyles(sDefinition);
  const { width } = useWindowDimensions();
  const shown = useAnimatedStyle(() => ({ opacity: faded(fade) }));

  return (
    <Animated.View style={[{ maxWidth: width - BUTTONS_ROOM }, shown]}>
      <Text lines={1} style={s.title}>
        {title}
      </Text>
    </Animated.View>
  );
}

/** The options of a page that draws its own title: the bar shows it once the
 *  page's one has scrolled away, and names the page from the start to whoever
 *  goes back to it. */
export function titleOnScroll(title: string, fade: BarFade): NativeStackNavigationOptions {
  return { title, headerTitle: () => <BarTitle title={title} fade={fade} /> };
}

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

const sDefinition = styles({
  title: { ...type.heading, fontSize: 17, lineHeight: 22 },
  ground: { flex: true, bg: 'bg' },
});
