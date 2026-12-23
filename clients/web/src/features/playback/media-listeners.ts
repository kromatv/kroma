export type MediaListener = readonly [event: string, listener: () => void];

/** Adds the listeners in order, and answers what takes them all off again. */
export function addMediaListeners(
  media: Pick<HTMLMediaElement, 'addEventListener' | 'removeEventListener'>,
  listeners: readonly MediaListener[],
): () => void {
  for (const [event, listener] of listeners) {
    media.addEventListener(event, listener);
  }
  return () => {
    for (const [event, listener] of listeners) {
      media.removeEventListener(event, listener);
    }
  };
}
