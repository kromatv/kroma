/** What an app holds while it is open, or an error in words when it is not. */
export function opened<T>(name: string, held: T | undefined): T {
  if (held === undefined) {
    throw new Error(`${name} is not open yet`);
  }
  return held;
}
