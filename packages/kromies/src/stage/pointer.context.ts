import { createContext, type RefObject } from 'react';
import type { Point } from '../move/gaze';

const AHEAD: RefObject<Point> = { current: [0, 0] };

/** Where a finger is on the stage, for a screen that has no pointer. */
export const PointerContext = createContext(AHEAD);
