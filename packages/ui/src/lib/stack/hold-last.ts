/** Puts `entry` last in `held`, above every entry already there, and returns
 *  what takes that entry out again. */
export function holdLast<T>(held: T[], entry: T): () => void {
  held.push(entry);
  return () => {
    const at = held.indexOf(entry);
    if (at !== -1) {
      held.splice(at, 1);
    }
  };
}
