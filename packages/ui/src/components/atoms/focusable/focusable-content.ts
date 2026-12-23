import type { ReactNode } from 'react';
import type { FocusState } from './focusable-types';
import type { ControlAt } from './use-control.hook';

type Held = Pick<FocusState, 'focused' | 'pressed'>;

/** What a control draws inside itself, for whoever knows whether it is pressed. */
export type Draw = (pressed: boolean) => ReactNode;

/** What a control's child render function is handed. */
export function stateOf({ pointer, look }: ControlAt, held: Held): FocusState {
  return { ...held, hovered: pointer.hovered, slots: look.paint.resolve(held.pressed) };
}

/** What a control draws inside itself in its live state. */
export function contentOf(at: ControlAt, held: Held): ReactNode {
  const { content } = at;
  return typeof content === 'function' ? content(stateOf(at, held)) : content;
}
