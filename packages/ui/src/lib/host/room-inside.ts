import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';

const AXES = {
  Top: 'Vertical',
  Bottom: 'Vertical',
  Start: 'Horizontal',
  End: 'Horizontal',
} as const;

type Side = keyof typeof AXES;

const stated = (style: TextStyle, kind: 'margin' | 'padding', side: Side) =>
  style[`${kind}${side}`] ?? style[`${kind}${AXES[side]}`] ?? style[kind] ?? 0;

/** What gives a text in `style` `room` more inside its box on `sides`, taken back from its
 *  margins so nothing moves. A side whose margin is no number is left as it is. */
export function roomInside(
  style: StyleProp<TextStyle>,
  room: number,
  sides: readonly Side[],
): TextStyle {
  const flat: TextStyle = { ...StyleSheet.flatten(style) };
  const grown: TextStyle = {};
  for (const side of sides) {
    const margin = stated(flat, 'margin', side);
    const padding = stated(flat, 'padding', side);
    if (typeof margin === 'number' && typeof padding === 'number') {
      grown[`margin${side}`] = margin - room;
      grown[`padding${side}`] = padding + room;
    }
  }
  return grown;
}
