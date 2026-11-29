import { useMemo } from 'react';
import { monthAfter, monthOf } from './calendar-dates';

interface PageBounds {
  min?: string;
  max?: string;
  numberOfMonths?: number;
  today: string;
}

/** The months a calendar shows, and how far its page may turn. */
interface CalendarPage {
  first: string;
  months: readonly string[];
  years: readonly string[];
  fit: (first: string) => string;
  allowed: (month: string) => boolean;
  canPrevious: boolean;
  canNext: boolean;
}

const yearOf = (at: string) => Number(at.slice(0, 4));

function yearsOf({ min, max, today }: Readonly<PageBounds>, months: readonly string[]) {
  const now = yearOf(today);
  const from = Math.min(min ? yearOf(min) : now - 100, yearOf(months[0] ?? today));
  const to = Math.max(max ? yearOf(max) : now + 10, yearOf(months.at(-1) ?? today));
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, at) => String(from + at));
}

interface PageRange {
  lowest: string | undefined;
  top: string | undefined;
  highest: string | undefined;
}

const monthOrNone = (at: string | undefined) => (at === undefined ? undefined : monthOf(at));

const meets = (bound: string | undefined, holds: (bound: string) => boolean) =>
  bound === undefined || holds(bound);

function pageRange({ min, max }: Readonly<PageBounds>, count: number): PageRange {
  const top = monthOrNone(max);
  return {
    lowest: monthOrNone(min),
    top,
    highest: top === undefined ? undefined : monthAfter(top, 1 - count),
  };
}

function fitIn({ lowest, highest }: Readonly<PageRange>, at: string): string {
  const under = highest !== undefined && at > highest ? highest : at;
  return lowest !== undefined && under < lowest ? lowest : under;
}

/** The page `month` asks for, kept inside `min` and `max`. */
function useCalendarPage(bounds: Readonly<PageBounds>, month: string): CalendarPage {
  const count = Math.max(1, Math.trunc(bounds.numberOfMonths ?? 1));
  const range = pageRange(bounds, count);
  const { lowest, top, highest } = range;
  const fit = (at: string) => fitIn(range, at);
  const first = fit(month);
  const months = useMemo(
    () => Array.from({ length: count }, (_, at) => monthAfter(first, at)),
    [first, count],
  );
  const { min, max, today } = bounds;
  const years = useMemo(
    () => yearsOf({ min, max, today, numberOfMonths: count }, months),
    [min, max, today, count, months],
  );
  return {
    first,
    months,
    years,
    fit,
    allowed: (at) => meets(lowest, (low) => at >= low) && meets(top, (high) => at <= high),
    canPrevious: meets(lowest, (low) => first > low),
    canNext: meets(highest, (high) => first < high),
  };
}

export type { CalendarPage };
export { useCalendarPage };
