import type { StyleProp } from 'react-native';
import { staticStates } from '#ui/core/atomic/static-style';
import { type CoatName, GROUP_STATES } from '#ui/core/conditions';
import type { AnyStyle } from '#ui/core/types';

/** What `style` changes in a state: the coat of every `styles()`
 *  entry in it that declares that state. */
export function coatOf(style: unknown, state: CoatName): StyleProp<AnyStyle> {
  if (Array.isArray(style)) {
    return style.map((one: unknown) => coatOf(one, state));
  }
  return typeof style === 'object' && style !== null ? staticStates(style)[state] : null;
}

/** Whether a style changes with the control around whatever wears it. */
export function followsGroup(style: unknown): boolean {
  if (Array.isArray(style)) {
    return style.some(followsGroup);
  }
  if (typeof style !== 'object' || style === null) {
    return false;
  }
  const states = staticStates(style);
  return GROUP_STATES.some((name) => states[name] !== undefined);
}
