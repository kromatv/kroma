import { defineControl, typed } from '#ui/lib/control';
import { NONE } from '#ui/lib/parts/one-or-many';

const held = (value: readonly string[], next: readonly string[]) =>
  value.length === next.length && next.every((date, at) => value[at] === date) ? value : next;

/** The open state of a `<DatePicker.Root>` and the days it holds: one date as a
 *  list of one, a span as its two ends. A pick closes it. */
const datePickerControl = defineControl('date-picker', {
  state: { open: false, value: typed<readonly string[]>(NONE) },
  actions: {
    pick: ({ value }, date: string) => ({ value: held(value, [date]), open: false }),
    span: ({ value }, from: string, to: string) => ({
      value: held(value, [from, to]),
      open: false,
    }),
  },
  reasons: ['toggle', 'outside', 'escape', 'back', 'set'],
});

export { datePickerControl };
