import type { DayLook } from './calendar-context';
import { addDays, firstOf, lastOf, monthOf, ordered } from './calendar-dates';

/** What a grid draws as picked: the days held, or the span between two ends. */
export interface Picked {
  values: readonly string[];
  span: readonly [string, string] | null;
}

interface Picking {
  value: readonly string[];
  range: boolean;
  anchor: string | null;
  cursor: string | null;
}

/** The days to draw as picked. A span half picked runs from its first end to
 *  the day under the focus, so the reader sees what the second press will hold. */
export function pickedOf({ value, range, anchor, cursor }: Picking): Picked {
  if (!range) {
    return { values: value, span: null };
  }
  const [from, to] = anchor === null ? value : [anchor, cursor];
  return { values: [], span: from === undefined ? null : ordered(from, to ?? from) };
}

function spanLook(date: string, span: Picked['span']): DayLook | null {
  if (span === null) {
    return null;
  }
  if (date === span[0] || date === span[1]) {
    return 'selected';
  }
  return date > span[0] && date < span[1] ? 'middle' : null;
}

/** The face `date` wears in its own month. */
export function lookOf(date: string, picked: Picked, today: string): DayLook {
  const inSpan = spanLook(date, picked.span);
  if (inSpan !== null) {
    return inSpan;
  }
  if (picked.values.includes(date)) {
    return 'selected';
  }
  return date === today ? 'today' : 'plain';
}

const daysOf = (month: string) =>
  Array.from({ length: Number(lastOf(month).slice(8)) }, (_, at) => addDays(firstOf(month), at));

/** The one day Tab stops on: the first of `candidates` on the page and open to
 *  a pick, else the first such day of the page. */
export function tabStopOf(
  candidates: readonly (string | null | undefined)[],
  months: readonly string[],
  available: (date: string) => boolean,
): string | undefined {
  const shown = (date: string) => months.includes(monthOf(date)) && available(date);
  const found = candidates.find(
    (date): date is string => date !== null && date !== undefined && shown(date),
  );
  return found ?? months.flatMap(daysOf).find(available);
}
