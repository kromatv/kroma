// The pointer leaves the handle at once, and from then on the cursor and the text selection are
// the page's.

import { webDocument } from '#ui/lib/dom/dom';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';

const CURSOR: Record<GroupOrientation, string> = {
  horizontal: 'col-resize',
  vertical: 'row-resize',
};

const NOOP = () => {};

// One `!important` rule: an inline cursor on the body loses to every button and link the pointer
// crosses.
function ruleFor(orientation: GroupOrientation): string {
  return `*, *::before, *::after { cursor: ${CURSOR[orientation]} !important; user-select: none !important; }`;
}

/** Take the page for the length of a drag; returns the release. */
function holdCursor(orientation: GroupOrientation): () => void {
  const doc = webDocument();
  if (!doc?.head) {
    return NOOP;
  }
  const style = doc.createElement('style');
  style.dataset.kromaResize = orientation;
  style.textContent = ruleFor(orientation);
  doc.head.append(style);
  return () => style.remove();
}

export { holdCursor };
