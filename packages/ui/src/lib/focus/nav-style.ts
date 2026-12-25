import type { NavigatorViewProps } from '@kromatv/spatial-nav/react';
import type { StyleProp, ViewStyle } from 'react-native';
import { registered } from '#ui/core';

// The navigator's `style` type follows the react-native copy the app resolves, and the
// television's and the phone's are not assignable to each other.
type NavigatorStyle = NavigatorViewProps['style'];

export const flat = (style: StyleProp<ViewStyle>[] | StyleProp<ViewStyle>): NavigatorStyle =>
  registered(style as never);
