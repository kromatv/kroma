import type { ReactNode, Ref } from 'react';
import type { View, ViewProps } from 'react-native';

/** What a finger, a mouse or the platform's focus does to a control. */
export interface Presses {
  onPress?: () => void;
  onLongPress?: () => void;
  delayLongPress?: number;
  onPressIn?: () => void;
  onPressOut?: () => void;
  onHoverIn?: () => void;
  onHoverOut?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  hitSlop?: ViewProps['hitSlop'];
}

/** What a touch control asks of the view it is pressed on. */
export interface PressHostProps extends Presses, Omit<ViewProps, keyof Presses | 'children'> {
  children: ReactNode;
  ref?: Ref<View>;
  /** Kept out of the platform's own focus, where the kit moves it itself. */
  unfocusable: boolean;
}
