// `localeCompare` orders by the build's locale, and this output must be the same bytes on every
// machine.

/** Compares by UTF-16 code unit - the machine-independent ordering. */
export function byCodeUnit(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}
