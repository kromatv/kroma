import { styles, Text, useStyles } from '@kromatv/ui/kit';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { type BarFade, faded } from '#mobile/lib/bar-fade';
import { type } from '#mobile/lib/theme';

const BACK_ROOM = 68;
const END_ROOM = 24;
const BUTTON_ROOM = 50;

export interface BarTitleProps {
  children: string;
  /** Brings the title in once the page's own has scrolled away. */
  fade?: BarFade;
  /** How many controls end the bar. */
  buttons?: number;
}

/** The name of a page in the bar over it. The app draws it: behind a title of
 *  its own, iOS stands a band that ends on a line. */
export function BarTitle({ children, fade, buttons = 0 }: Readonly<BarTitleProps>) {
  const s = useStyles(sDefinition);
  const { width } = useWindowDimensions();
  const shown = useAnimatedStyle(() => ({ opacity: fade ? faded(fade) : 1 }));
  const room = { maxWidth: width - BACK_ROOM - END_ROOM - buttons * BUTTON_ROOM };

  return (
    <Animated.View style={[room, shown]}>
      <Text lines={1} accessibilityRole={fade ? undefined : 'header'} style={s.title}>
        {children}
      </Text>
    </Animated.View>
  );
}

const sDefinition = styles({ title: { ...type.section } });
