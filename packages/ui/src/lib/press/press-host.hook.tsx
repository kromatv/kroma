import type { ReactElement } from 'react';
import { Platform, usePressability } from 'react-native';
import { MovingView } from '#ui/lib/motion/animated-host';
import type { PressHostProps } from './press-host-types';

const FOCUS_PROP = Platform.OS === 'ios' ? 'isTVSelectable' : 'focusable';

/** The view a touch control is pressed on: React Native's own press rules on the platform's view, without the Pressable and the View around it. */
export function usePressHost({
  unfocusable,
  onPress,
  ...view
}: Readonly<PressHostProps>): ReactElement {
  const presses = usePressability({ ...view, onPress });
  return (
    <MovingView
      accessible
      collapsable={false}
      {...{ [FOCUS_PROP]: !unfocusable }}
      {...view}
      {...presses}
    />
  );
}
