import type { StyleProp, TextStyle } from 'react-native';
import { artHalo } from '#ui/core';
import { roomInside } from './room-inside';

/** The room a text needs round it for its halo to end softly: iOS cuts a halo at the
 *  box of its text, so the box grows by the halo and its margins give that back. */
export function haloRoom(style: StyleProp<TextStyle>): TextStyle | null {
  return roomInside(style, artHalo.textShadowRadius, ['Top', 'Bottom', 'Start', 'End']);
}
