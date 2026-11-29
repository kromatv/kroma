import type { TextDirection } from '@kromatv/i18n';
import {
  addDays,
  addMonths,
  monthAfter,
  monthOf,
  type CalendarWeekday,
  weekStartOf,
} from './calendar-dates';

type Step = -1 | 1;

/** What a key asks the cursor to do: step a day, a week, a month or a year, or
 *  go to an end of its week. */
export interface CalendarMove {
  by: 'day' | 'week' | 'month' | 'year' | 'weekEdge';
  step: Step;
}

/** What a move may land on. */
export interface CalendarBounds {
  min: string | undefined;
  max: string | undefined;
  weekStart: CalendarWeekday;
  available: (date: string) => boolean;
}

const SEARCH = 400;

const ACROSS: Readonly<Record<string, Step>> = {
  ArrowLeft: -1,
  Left: -1,
  left: -1,
  ArrowRight: 1,
  Right: 1,
  right: 1,
};

const DOWNWARD: Readonly<Record<string, CalendarMove>> = {
  ArrowUp: { by: 'week', step: -1 },
  Up: { by: 'week', step: -1 },
  up: { by: 'week', step: -1 },
  ArrowDown: { by: 'week', step: 1 },
  Down: { by: 'week', step: 1 },
  down: { by: 'week', step: 1 },
  PageUp: { by: 'month', step: -1 },
  PageDown: { by: 'month', step: 1 },
  Home: { by: 'weekEdge', step: -1 },
  End: { by: 'weekEdge', step: 1 },
};

/** The move a key or a remote direction asks for, or null for one the grid
 *  leaves alone. The arrows across follow the reading direction; Shift turns a
 *  month into a year. */
export function moveOf(
  key: string,
  { dir, shift }: Readonly<{ dir: TextDirection; shift: boolean }>,
): CalendarMove | null {
  const across = ACROSS[key];
  if (across !== undefined) {
    return { by: 'day', step: dir === 'rtl' ? flip(across) : across };
  }
  const move = DOWNWARD[key];
  if (move?.by === 'month' && shift) {
    return { by: 'year', step: move.step };
  }
  return move ?? null;
}

const flip = (step: Step): Step => (step === 1 ? -1 : 1);

const REACH: Readonly<
  Record<CalendarMove['by'], (from: string, step: Step, weekStart: CalendarWeekday) => string>
> = {
  day: (from, step) => addDays(from, step),
  week: (from, step) => addDays(from, 7 * step),
  month: (from, step) => addMonths(from, step),
  year: (from, step) => addMonths(from, 12 * step),
  weekEdge: (from, step, weekStart) => addDays(weekStartOf(from, weekStart), step === 1 ? 6 : 0),
};

function clamped(date: string, { min, max }: CalendarBounds): string {
  if (min !== undefined && date < min) {
    return min;
  }
  return max !== undefined && date > max ? max : date;
}

/** Where `move` takes the cursor from `from`: the first day it may land on in
 *  the move's direction, inside the bounds, or null where there is none. */
export function landing(from: string, move: CalendarMove, bounds: CalendarBounds): string | null {
  const stride = (move.by === 'week' ? 7 : 1) * (move.by === 'weekEdge' ? -move.step : move.step);
  let at = clamped(REACH[move.by](from, move.step, bounds.weekStart), bounds);
  for (let tries = 0; tries < SEARCH && at !== from; tries += 1) {
    if (bounds.available(at)) {
      return at;
    }
    const next = clamped(addDays(at, stride), bounds);
    if (next === at) {
      return null;
    }
    at = next;
  }
  return null;
}

/** The first month to show so `date` is on the page, turning as few as it can. */
export function pageFor(date: string, first: string, count: number): string {
  const month = monthOf(date);
  if (month < first) {
    return month;
  }
  const last = monthAfter(first, count - 1);
  return month > last ? monthAfter(month, 1 - count) : first;
}

/** Whether a week's step from `from` runs off the weeks a grid draws: the press
 *  is then the navigator's, to carry the focus out of the grid. */
export function leavesWeeks(
  from: string,
  move: CalendarMove,
  weeks: readonly (readonly string[])[],
): boolean {
  if (move.by !== 'week') {
    return false;
  }
  const target = addDays(from, 7 * move.step);
  const first = weeks[0]?.[0] ?? from;
  const last = weeks.at(-1)?.at(-1) ?? from;
  return target < first || target > last;
}
