import { useEffect, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

export interface DriftSpec {
  /** Travel as a fraction of the measured box, per axis. */
  x: number;
  y: number;
  /** The constant overscan that keeps an edge out of frame while it pans. Held
   *  still rather than animated: a scale in flight makes a compositor
   *  re-rasterise the layer on every frame. */
  zoom: number;
  /** How long the pan takes to cross its travel, in ms. */
  ms: number;
  /** The measured box the fractions are taken against. React Native cannot
   *  interpret a percentage inside a transform, so the native half needs the
   *  pixels; the web half ignores these and lets CSS take the percentage. */
  width: number;
  height: number;
}

/**
 * The drift for the artwork layer: a slow pan across a frame held oversized for
 * it, one way, from the moment the layer mounts. Belongs on an `Animated.View` - it carries an
 * `Animated.Value`, which is why it is cast rather than typed.
 */
export function useDrift(spec: Readonly<DriftSpec>): StyleProp<ViewStyle> {
  const { x, y, zoom, ms, width, height } = spec;
  const [clock] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.timing(clock, {
      toValue: 1,
      duration: ms,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [clock, ms]);

  return {
    transform: [
      {
        translateX: clock.interpolate({
          inputRange: [0, 1],
          outputRange: [width * x, -width * x],
        }),
      },
      {
        translateY: clock.interpolate({
          inputRange: [0, 1],
          outputRange: [height * y, -height * y],
        }),
      },
      { scale: zoom },
    ],
  };
}

/** The colour grade for the artwork. A CSS filter, so the panel has none. */
export const GRADE: StyleProp<ViewStyle> = null;
