import { Animated } from 'react-native';

/** A value a finger moves. The browser has no driver of its own to give it to. */
export const drivenValue = (at: number): Animated.Value => new Animated.Value(at);
