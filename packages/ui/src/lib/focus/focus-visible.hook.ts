import { useState } from 'react';
import { useFocusHidden } from '#ui/lib/input/input-source';

/**
 * Whether the current focus is one the viewer asked for, in the browser's
 * `:focus-visible` sense: true for keys and the remote, false for a cursor that
 * merely swept past.
 *
 * The spatial navigator focuses on mouse-enter once a pointer has moved and
 * never blurs on leave, because its model keeps exactly one focus owner. Without
 * this the amber ring parks on whatever the cursor passed last.
 *
 * `focus` identifies WHAT holds the focus, not merely that something does: a
 * cluster whose selection moves between its own controls has to re-read the
 * modality on every move, so passing a boolean there would answer for the first
 * control and never again. A boolean is right where the control is its own
 * focus owner.
 *
 * `<Focusable>` applies this to its ring and to a recipe's `':focus'`. Anything
 * resolving a recipe directly (a control whose focus visuals live on a parent,
 * or on a `<Box>` that is not itself focusable) must ask here too, or `':focus'`
 * would mean two different things depending on how it was reached.
 */
export function useFocusVisible(focus: unknown): boolean {
  return useFocusVisibleBy(focus, useFocusHidden());
}

/** {@link useFocusVisible} for a caller that already holds the input source's `focusHidden`. */
export function useFocusVisibleBy(focus: unknown, focusHidden: () => boolean): boolean {
  const held = focus !== false && focus != null;
  const [seen, setSeen] = useState(() => ({ focus, visible: !focusHidden() }));
  const moved = seen.focus !== focus;
  const visible = moved && held ? !focusHidden() : seen.visible;
  if (moved) {
    setSeen({ focus, visible });
  }
  return held && visible;
}
