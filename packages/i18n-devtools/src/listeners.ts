/** Adds `listener` to `listeners` and answers what takes it out again. */
export function subscribe(listeners: Set<() => void>, listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyAll(listeners: ReadonlySet<() => void>): void {
  for (const listener of listeners) {
    listener();
  }
}
