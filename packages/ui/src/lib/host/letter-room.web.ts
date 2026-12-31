import type { StyleProp, TextStyle } from 'react-native';

/** The room under a title whose lines are shorter than its letters, or `null` where its style
 *  already leaves it. */
export function letterRoom(_style: StyleProp<TextStyle>): TextStyle | null {
  return null;
}
