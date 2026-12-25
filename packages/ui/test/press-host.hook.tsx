import type { ReactElement } from 'react';
import { Animated, Pressable } from 'react-native';
import { UNFOCUSABLE } from '#ui/lib/focus/focus-types';
import type { PressHostProps } from '#ui/lib/press/press-host-types';

const MovingPressable = Animated.createAnimatedComponent(Pressable);

/** The press host of a device where React Native's press rules cannot load: a Pressable drawing the dip as a value. */
export function usePressHost({ unfocusable, ...props }: Readonly<PressHostProps>): ReactElement {
  return <MovingPressable {...(unfocusable ? UNFOCUSABLE : null)} {...props} />;
}
