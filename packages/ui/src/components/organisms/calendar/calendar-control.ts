import { defineControl, typed } from '#ui/lib/control';
import { NONE, only, toggled } from '#ui/lib/parts/one-or-many';
import { monthAfter, ordered } from './calendar-dates';

const inOrder = (values: readonly string[]) => [...values].sort((a, b) => a.localeCompare(b));

function spanned(values: readonly string[], from: string, to: string) {
  const [start, end] = ordered(from, to);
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
      value: multiple ? inOrder(toggled(value, date)) : only(value, date),
    }),
    span: ({ value }, from: string, to: string) => spanned(value, from, to),
    previous: ({ month }) => ({ month: monthAfter(month, -1) }),
    next: ({ month }) => ({ month: monthAfter(month, 1) }),
  },
  reasons: ['keys', 'select'],
});

export { calendarControl };
