import { type RefObject, use } from 'react';
import type { Point } from '../move/gaze';
import { PointerContext } from './pointer.context';

/** Where the finger is on the stage. */
export function usePointer(): RefObject<Point> {
  return use(PointerContext);
}
