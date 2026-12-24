import type { ComponentType } from 'react';
import { View } from 'react-native';
import { unstable_createAnimatedComponentWithAllowlist } from 'react-native/Libraries/Animated/createAnimatedComponent';

const MOVES = { style: { opacity: true, transform: true } } as const;

/** `component` drawing an `Animated.Value` in its opacity or its transform.
 *  React Native's own wrapper searches every prop for one, on every draw. */
export const animatedHost = <P>(component: ComponentType<P>): ComponentType<P> =>
  unstable_createAnimatedComponentWithAllowlist(component, MOVES);

/** A view that fades or moves, and animates nothing else. */
export const MovingView = animatedHost(View);
