import type { RefObject } from 'react';

/** What a control tells the shape check about the ring it may be drawing. */
export interface RingShapeInput {
  box: RefObject<unknown>;
  label: string | undefined;
  showRing: boolean;
  visible: boolean;
  hovered: boolean;
}

/** Flags, in development, a ring shown square around a picture. Native draws
 *  its tiles as their own shape, so only the browser targets measure. */
export const useRingShapeCheck: (input: Readonly<RingShapeInput>) => void = () => undefined;
