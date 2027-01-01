import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import { roomInside } from './room-inside';

const HEAD = 0.1;

/** The room over a title whose lines are shorter than its letters: iOS cuts a text at the box of
 *  its lines, and the dot of an "i" goes further up. */
export function letterRoom(style: StyleProp<TextStyle>): TextStyle {
  const { fontSize = 0 } = { ...StyleSheet.flatten(style) };
  return roomInside(style, Math.ceil(fontSize * HEAD), ['Top']);
}
