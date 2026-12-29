import type { NodeHandle } from '@kromatv/spatial-nav/react';
import { useEffect, useRef, useState } from 'react';
import { useFocusEntry } from '#ui/lib/focus/focus-entry';

/** The screen-entry half of a focusable: whether this control is the one the
 *  screen opens on, and the press that moves the ring before it acts. */
function useEntryFocus(autoFocus: boolean | undefined, press: () => void) {
  const { focusSettled } = useFocusEntry();
  // Once, at mount, or a virtual rail's first tile takes the focus each time it scrolls back into
  // view.
  const [isEntry] = useState(() => autoFocus === true && !focusSettled());

  // `<DefaultFocus>` decides when the tree is first built, too early for a control that arrives
  // with its data.
  const entry = useRef<NodeHandle>(null);
  const opened = useRef(false);
  useEffect(() => {
    // Again when a row of a page that is kept is drawn again, with the focus elsewhere by then.
    if (isEntry && !(opened.current && focusSettled())) {
      opened.current = true;
      entry.current?.focus();
    }
  }, [isEntry, focusSettled]);

  // Moves the ring first, or the next arrow press carries on from where the remote left it.
  const pointerPress = () => {
    entry.current?.focus();
    press();
  };

  return { entry, isEntry, pointerPress };
}

export { useEntryFocus };
