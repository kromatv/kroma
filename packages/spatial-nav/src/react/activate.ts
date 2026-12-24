import type { ItemPlace } from './item-pointer';

/** What a screen reader's activation does: it selects the item the ring is on,
 *  and moves the ring to any other. The navigator's focus is not the
 *  platform's, so the two can be apart. */
export function activate({ host, id }: ItemPlace, onSelect: (() => void) | undefined): void {
  if (host.navigator.focusedId === id) {
    onSelect?.();
  } else {
    host.requestFocus(id);
  }
}
