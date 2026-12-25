import { defineControl, typed } from '#ui/lib/control';
import { NONE, only, toggled } from '#ui/lib/parts/one-or-many';

/** The open state and the picked values of a `<Select.Root>`, a single
 *  select's value held as a list of one. */
const selectControl = defineControl('select', {
  state: { open: false, value: typed<readonly string[]>(NONE) },
  options: { multiple: false },
  actions: {
    trigger: () => ({ open: true }),
    select: ({ value: values, multiple }, value: string) =>
      multiple ? { value: toggled(values, value) } : { value: only(values, value), open: false },
  },
  reasons: ['select', 'outside', 'escape', 'back'],
});

export { selectControl };
