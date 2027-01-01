import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import { roomInside } from './room-inside';

const ACCENT = 0.26;

/** The room over a title whose lines are shorter than its letters: iOS cuts a text at the box of
 *  its lines, and the dot of an "i" or the accent of an "É" goes further up. */
export function letterRoom(style: StyleProp<TextStyle>): TextStyle {
  const { fontSize = 0 } = { ...StyleSheet.flatten(style) };
  return roomInside(style, Math.ceil(fontSize * ACCENT), ['Top']);
}
