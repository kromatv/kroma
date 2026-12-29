import { Activity, type ReactNode, startTransition, useEffect, useState } from 'react';

/** A part of a screen that is slow to draw. In a screen made ahead it is drawn too, but opening
 *  the screen never waits for it: it shows right after. */
export function OnceOpen({ children }: Readonly<{ children: ReactNode }>) {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => startTransition(() => setIsOpen(true)), []);
  return <Activity mode={isOpen ? 'visible' : 'hidden'}>{children}</Activity>;
}
