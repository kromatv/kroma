import type { ReactNode } from 'react';
import { type StyleProp, Text, type TextStyle } from 'react-native';

type StaticRest = { children?: string | number | Array<string | number>; testID?: string };

/** React Native has no cheaper host than its Text, so every string is one. */
export function isStaticText(_rest: Readonly<Record<string, unknown>>): _rest is StaticRest {
  return false;
}

export interface StaticTextProps {
  style?: StyleProp<TextStyle>;
  lines?: number;
  grow?: number;
  children?: ReactNode;
  testID?: string;
}

/** The Text a string renders as, following the system text size up to `grow`. */
export function StaticText({ style, lines, grow, children, testID }: Readonly<StaticTextProps>) {
  return (
    <Text numberOfLines={lines} maxFontSizeMultiplier={grow} style={style} testID={testID}>
      {children}
    </Text>
  );
}
