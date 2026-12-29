import { type RefObject, useEffect } from 'react';

const SLOP = 8;

const refuse = (event: Event) => event.preventDefault();

/** Keeps a drag across `host` from following the link it was let go over, and from dragging that link. */
export function useDragGuard(host: RefObject<unknown>): void {
  useEffect(() => {
    const node = host.current;
    if (!(node instanceof HTMLElement)) {
      return undefined;
    }
    let downAt = 0;
    const onDown = (event: PointerEvent) => {
      downAt = event.clientX;
    };
    const onClick = (event: MouseEvent) => {
      if (event.detail > 0 && Math.abs(event.clientX - downAt) > SLOP) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    node.addEventListener('pointerdown', onDown, true);
    node.addEventListener('click', onClick, true);
    node.addEventListener('dragstart', refuse);
    return () => {
      node.removeEventListener('pointerdown', onDown, true);
      node.removeEventListener('click', onClick, true);
      node.removeEventListener('dragstart', refuse);
    };
  }, [host]);
}
