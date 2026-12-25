import type { StyleProp } from 'react-native';
import type { AnyStyle } from '#ui/core/types';
import { useControlPart } from '#ui/lib/press/control-part';
import { coatOf } from './coat-of';

/** What `style` changes in the live state of the control around. */
export function useGroupCoats(style: unknown): StyleProp<AnyStyle> {
  const part = useControlPart();
  if (!part) {
    return null;
  }
  return [
    part.hovered ? coatOf(style, 'group:hover') : null,
    part.visible ? coatOf(style, 'group:focus') : null,
    part.pressed ? coatOf(style, 'group:press') : null,
  ];
}
