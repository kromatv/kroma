import type { ComponentType } from 'react';
import { unstable_createAnimatedComponentWithAllowlist } from 'react-native/Libraries/Animated/createAnimatedComponent';
import { NativeView } from '#ui/lib/host/native-host';

const MOVES = { style: { opacity: true, transform: true } } as const;

const animatedHost = <P>(component: ComponentType<P>): ComponentType<P> =>
  unstable_createAnimatedComponentWithAllowlist(component, MOVES);

/** A view that fades or moves, and animates nothing else: React Native's own
 *  searches every prop for an `Animated.Value`, on every draw. */
export const MovingView = animatedHost(NativeView);
