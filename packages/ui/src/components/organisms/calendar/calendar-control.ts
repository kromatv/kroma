import { defineControl, typed } from '#ui/lib/control';
import { monthAfter } from './calendar-dates';

const NONE: readonly string[] = [];

const toggled = (values: readonly string[], date: string) =>
  values.includes(date)
    ? values.filter((held) => held !== date)
    : [...values, date].sort((a, b) => a.localeCompare(b));

const only = (values: readonly string[], date: string) =>
  values.length === 1 && values[0] === date ? values : [date];

function spanned(values: readonly string[], from: string, to: string) {
  const [start, end] = from <= to ? [from, to] : [to, from];
  return values.length === 2 && values[0] === start && values[1] === end
    ? {}
    : { value: [start, end] };
}

/** The days a `<Calendar.Root>` holds and the first month it shows. One date is
 *  held as a list of one, several in order, a range as its two ends. */
const calendarControl = defineControl('calendar', {
  state: { value: typed<readonly string[]>(NONE), month: '' },
  options: { multiple: false },
  actions: {
    pick: ({ value, multiple }, date: string) => ({
      value: multiple ? toggled(value, date) : only(value, date),
    }),
    span: ({ value }, from: string, to: string) => spanned(value, from, to),
    previous: ({ month }) => ({ month: monthAfter(month, -1) }),
    next: ({ month }) => ({ month: monthAfter(month, 1) }),
  },
  reasons: ['keys', 'select'],
});

export { calendarControl, NONE };
