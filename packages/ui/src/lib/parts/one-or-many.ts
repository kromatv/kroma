export const NONE: readonly string[] = [];

/** What one value or a list of them holds, '' being nothing. */
export function listOf(value: string | readonly string[]): readonly string[] {
  if (typeof value !== 'string') {
    return value;
  }
  return value === '' ? NONE : [value];
}

/** `values` with `value` taken out, or put last when it was not in. */
export const toggled = (values: readonly string[], value: string): readonly string[] =>
  values.includes(value) ? values.filter((each) => each !== value) : [...values, value];

/** `value` alone, as the same list when it already was. */
export const only = (values: readonly string[], value: string): readonly string[] =>
  values.length === 1 && values[0] === value ? values : [value];

/** A value prop that holds one value, or a list of them under `multiple`. */
export type OneOrManyProps<D> =
  | { multiple?: false; onValueChange?: (next: string, details: D) => void }
  | { multiple: true; onValueChange?: (next: string[], details: D) => void };

/** Reports a list of values in the shape the props asked for: the list itself
 *  under `multiple`, else its first value, or '' when it is empty. */
export function reportOneOrMany<D>(
  props: Readonly<OneOrManyProps<D>>,
  next: readonly string[],
  details: D,
): void {
  if (props.multiple) {
    props.onValueChange?.([...next], details);
  } else {
    props.onValueChange?.(next[0] ?? '', details);
  }
}
