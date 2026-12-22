/** The number typed in a field: null while it is blank, `NaN` for anything
 *  that is not one. */
export function typedNumber(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === '' ? null : Number(trimmed);
}

/** {@link typedNumber}, null for anything that is not a number too. */
export function typedCount(text: string): number | null {
  const typed = typedNumber(text);
  return Number.isFinite(typed) ? typed : null;
}
