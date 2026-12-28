import { createContext, useContext } from 'react';
import type { RingToken } from '#ui/core/theme';

/** What a <Focusable> tells what is drawn inside it: the state it is in, which
 *  ring it would draw, and how to take the ring off itself. */
export interface ControlPart {
  /** Its focus is showing. */
  visible: boolean;
  hovered: boolean;
  /** The focus ring is drawn right now, on the control or on a part of it. */
  ringed: boolean;
  pressed: boolean;
  token: RingToken | null;
  claim: () => () => void;
}

const ControlPartContext = createContext<ControlPart | null>(null);

export const ControlPartProvider = ControlPartContext.Provider;

/** The nearest <Focusable> around, or null outside of one. */
export function useControlPart(): ControlPart | null {
  return useContext(ControlPartContext);
}
