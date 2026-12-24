import { styles, Text, useStyles } from '@kromatv/ui/kit';
import type { NativeStackNavigationOptions } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { type BarFade, faded } from '#mobile/lib/bar-fade';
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

const sDefinition = styles({ title: { ...type.section } });
