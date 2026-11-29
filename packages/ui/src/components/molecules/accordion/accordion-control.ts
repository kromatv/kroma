import { defineControl, typed } from '#ui/lib/control';

const NONE: readonly string[] = [];

const toggled = (values: readonly string[], value: string): readonly string[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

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

export { accordionControl, NONE };
