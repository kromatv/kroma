import type { StyleProp, TextStyle } from 'react-native';

/** The room a text needs round it for its halo to end softly, or `null` where the
 *  platform lets a halo leave the box of its text. */
export function haloRoom(_style: StyleProp<TextStyle>): TextStyle | null {
  return null;
}
