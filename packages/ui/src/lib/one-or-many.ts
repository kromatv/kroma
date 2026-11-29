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
