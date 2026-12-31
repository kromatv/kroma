import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import { roomInside } from './room-inside';

const FOOT = 0.1;

/** The room under a title whose lines are shorter than its letters: a phone and a television
 *  cut a text at the box of its lines, and the foot of a "g" goes further down. */
export function letterRoom(style: StyleProp<TextStyle>): TextStyle | null {
  const { fontSize = 0 } = { ...StyleSheet.flatten(style) };
  return roomInside(style, Math.ceil(fontSize * FOOT), ['Bottom']);
}
