import { type ReactNode, useState } from 'react';
import { createFocusEntry, FocusEntryProvider } from './focus-entry';

/** A part of a screen whose contents replace one another: give it a new `key` for each,
 *  and the `autoFocus` inside takes the focus again. */
export function FreshFocus({ children }: Readonly<{ children: ReactNode }>) {
  const [entry] = useState(createFocusEntry);
  return <FocusEntryProvider value={entry}>{children}</FocusEntryProvider>;
}
