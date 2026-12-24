import type { ReactElement } from 'react';
import { type StyleProp, Text, type TextStyle } from 'react-native';

/** What a string is drawn in: the way it is laid out, and whether another
 *  Text holds it. */
export interface TextHost {
  readonly direction: 'ltr' | 'rtl';
  readonly insideText: boolean;
}

const UNREAD: TextHost = { direction: 'ltr', insideText: false };

/** React Native works out by itself what a string is drawn in. */
export const useTextHost = (): TextHost => UNREAD;

type StaticRest = { children?: string | number | Array<string | number>; testID?: string };

/** React Native has no cheaper host than its Text, so every string is one. */
export function isStaticText(
  _rest: Readonly<Record<string, unknown>>,
  _host: TextHost,
): _rest is StaticRest {
  return false;
}

interface StaticTextProps extends StaticRest {
  style?: StyleProp<TextStyle>;
  lines?: number;
}

/** The Text a string is, returned by a component as its own element. */
export function staticText(
  { lines, ...props }: Readonly<StaticTextProps>,
  _host: TextHost,
): ReactElement {
  return <Text numberOfLines={lines} {...props} />;
}
