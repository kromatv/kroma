/** Names of props, each one spelled once: `satisfies Record<keyof OwnProps, true>`
 *  makes the compiler ask for the one that is missing. */
export type PropNames<K extends PropertyKey> = Readonly<Record<K, true>>;

/** The props a component did not read, for the element it passes them on to. */
export function without<P extends object, K extends PropertyKey>(
  props: P,
  names: PropNames<K>,
): Omit<P, K>;
export function without(props: object, names: object): object {
  return Object.fromEntries(Object.entries(props).filter(([name]) => !Object.hasOwn(names, name)));
}
