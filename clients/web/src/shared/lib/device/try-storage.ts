/** What `work` answers over the storage of the browser, or `null` where the
 *  browser refuses it or it holds something `work` cannot read. */
export function tryStorage<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}
