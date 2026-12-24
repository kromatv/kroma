import type { Rect } from '@kromatv/spatial-nav';

interface Measurable {
  getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
  measureInWindow: (
    answer: (...box: [x: number, y: number, width: number, height: number]) => void,
  ) => void;
}

// Fabric answers before `measureInWindow` returns; a platform that answers later
// leaves the rect unknown, and the navigator to its own order.
function measured(view: Measurable): Rect | null {
  const found: { rect: Rect | null } = { rect: null };
  view.measureInWindow((...box) => {
    const [x, y, width, height] = box;
    found.rect = { x, y, width, height };
  });
  return found.rect;
}

/** Where a view shows on screen, or null while the platform cannot say. */
export function onScreen(view: Measurable | null): Rect | null {
  if (view === null) {
    return null;
  }
  // A browser says where an element is at once, where react-native-web's
  // `measureInWindow` answers a tick too late for the move that asked.
  const box = view.getBoundingClientRect?.();
  return box ? { x: box.left, y: box.top, width: box.width, height: box.height } : measured(view);
}
