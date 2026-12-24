import type { ReactElement } from 'react';
import { View, type ViewProps } from 'react-native';

/** React Native has no cheaper host than its View, so every box is one. */
export function isStaticHost(_rest: Readonly<Record<string, unknown>>): boolean {
  return false;
}

/** React Native lays its views out by itself, so nothing reads this. */
export const useHostDirection = () => 'ltr' as const;

/** The View a box is, returned by a component as its own element. */
export function staticView(props: Readonly<ViewProps>, _direction: 'ltr' | 'rtl'): ReactElement {
  return <View {...props} />;
}

export { View as StaticView } from 'react-native';
