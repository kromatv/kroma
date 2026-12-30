import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import { artHalo } from '#ui/core';

const ROOM = artHalo.textShadowRadius;
const SIDES = [
  ['Top', 'Vertical'],
  ['Bottom', 'Vertical'],
  ['Start', 'Horizontal'],
  ['End', 'Horizontal'],
] as const;

type Side = (typeof SIDES)[number];

const stated = (style: TextStyle, kind: 'margin' | 'padding', [side, axis]: Side) =>
  style[`${kind}${side}`] ?? style[`${kind}${axis}`] ?? style[kind] ?? 0;

/** The room a text needs round it for its halo to end softly: iOS cuts a halo at the
 *  box of its text, so the box grows by the halo and its margins give that back. */
export function haloRoom(style: StyleProp<TextStyle>): TextStyle | null {
  const flat: TextStyle = { ...StyleSheet.flatten(style) };
  const room: TextStyle = {};
  for (const side of SIDES) {
    const margin = stated(flat, 'margin', side);
    const padding = stated(flat, 'padding', side);
    if (typeof margin === 'number' && typeof padding === 'number') {
      room[`margin${side[0]}`] = margin - ROOM;
      room[`padding${side[0]}`] = padding + ROOM;
    }
  }
  return room;
}
