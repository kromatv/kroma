import { createContext } from 'react';
import { stageHeight } from '#ui/lib/layout/fit-stage';

const UNMEASURED = 400;

/** What a page knows of its rows, from their place in it and their height. */
export interface PageTurns {
  measure: (at: number, height: number) => void;
  heightOf: (at: number) => number;
  /** The focus has come to the row `at`. */
  reach: (at: number) => void;
  onReach: (heard: () => void) => () => void;
  /** Whether the row `at` shows, with the page scrolled to the row in focus. The one before it is
   *  behind the top bar. */
  inView: (at: number) => boolean;
  /** When the row `at` is drawn among those out of view: the nearest first, up before down. */
  turnOf: (at: number) => number;
}

interface PageShape {
  /** How far above the row in focus the page comes to rest, in px. */
  lead: number;
  /** About how tall its first row is, in px, until it is measured. */
  opening?: number;
}

/** The rows of a page. */
export function createPageTurns({ lead, opening = UNMEASURED }: Readonly<PageShape>): PageTurns {
  const heights = new Map([[0, opening]]);
  const heard = new Set<() => void>();
  let focused = 0;

  const topOf = (at: number) => {
    let top = focused === 0 ? 0 : lead;
    for (let row = focused; row < at; row += 1) {
      top += heights.get(row) ?? UNMEASURED;
    }
    return top;
  };

  return {
    measure: (at, height) => {
      heights.set(at, height);
    },
    heightOf: (at) => heights.get(at) ?? 0,
    reach: (at) => {
      focused = at;
      heard.forEach((hear) => hear());
    },
    onReach: (hear) => {
      heard.add(hear);
      return () => {
        heard.delete(hear);
      };
    },
    inView: (at) => at >= focused && topOf(at) < stageHeight(),
    turnOf: (at) => (at > focused ? 2 * (at - focused) - 1 : 2 * (focused - at) - 2),
  };
}

export const PageTurnsContext = createContext<PageTurns | null>(null);

/** What the screen around does: comes in, stands still, or gives way to another. */
export type ScreenMotion = 'in' | 'still' | 'out';

export const ScreenMotionContext = createContext<ScreenMotion>('still');
