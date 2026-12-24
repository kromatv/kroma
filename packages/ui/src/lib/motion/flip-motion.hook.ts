import type { StyleProp, ViewStyle } from 'react-native';
import { useTowardsEnd } from '../language/direction';
import { useEasedValue } from './eased-value.hook';

/** The two moving faces of a two-state control: a fill that fades in, a thumb that slides. */
export interface FlipMotion {
  fill: StyleProp<ViewStyle>;
  slide: StyleProp<ViewStyle>;
}

/** Flips one native-driven value, so the fill and the slide arrive together. */
export function useFlipMotion(on: boolean, travel: number, durationMs: number): FlipMotion {
  const flip = useEasedValue(on ? 1 : 0, durationMs);
  const forward = useTowardsEnd(travel);
  const slide = flip.interpolate({ inputRange: [0, 1], outputRange: [0, forward] });
  return {
    fill: { opacity: flip },
    slide: { transform: [{ translateX: slide }] },
  };
}
