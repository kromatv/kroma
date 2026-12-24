import { Pressable } from 'react-native';
import { animatedHost } from '#ui/lib/motion/animated-host';

/** The pressable a touch control renders: animated, so the native press dip rides an Animated value. */
export const PressHost = animatedHost(Pressable);
