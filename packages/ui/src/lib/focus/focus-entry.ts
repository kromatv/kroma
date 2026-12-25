// `autoFocus` means where this screen opens, not a claim at every mount: a tile that scrolls back
// into a virtual row would steal the focus. It counts only until the focus has an owner.

import { createContext, useContext, useState } from 'react';

/** A focus claim belongs to one screen, including virtualized controls. */
export function createFocusEntry() {
  let settled = false;
  return {
    focusSettled: () => settled,
    markFocusSettled: () => {
      settled = true;
    },
    resetFocusEntry: () => {
      settled = false;
    },
  };
}
const Context = createContext<ReturnType<typeof createFocusEntry> | null>(null);
export const FocusEntryProvider = Context.Provider;
export function useFocusEntry() {
  const provided = useContext(Context);
  const [owned] = useState(() => (provided ? null : createFocusEntry()));
  const entry = provided ?? owned;
  if (!entry) {
    throw new Error('Focus entry requires its owning screen');
  }
  return entry;
}
