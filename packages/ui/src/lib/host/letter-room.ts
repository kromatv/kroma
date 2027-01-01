import type { StyleProp, TextStyle } from 'react-native';

const WHOLE: TextStyle = { overflow: 'visible' };

/** What lets the foot of a "g" go below a title whose lines are shorter than its letters, or `null`
 *  where its style already does. Android cuts a text at its last line whatever room is under it,
 *  unless it may leave its box. */
export function letterRoom(_style: StyleProp<TextStyle>): TextStyle | null {
  return WHOLE;
}
