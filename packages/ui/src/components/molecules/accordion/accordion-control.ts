import { defineControl, typed } from '#ui/lib/control';
import { NONE, toggled } from '#ui/lib/parts/one-or-many';

const alone = (values: readonly string[], value: string): readonly string[] =>
  values.includes(value) ? NONE : [value];

/** Which items of an `<Accordion.Root>` are open, one item's held as a list of
 *  one. */
const accordionControl = defineControl('accordion', {
  state: { value: typed<readonly string[]>(NONE) },
  options: { multiple: false },
  actions: {
    toggle: ({ value: values, multiple }, value: string) => ({
      value: multiple ? toggled(values, value) : alone(values, value),
    }),
  },
});

export { accordionControl };
