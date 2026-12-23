import { useState } from 'react';

interface Switched {
  on: boolean;
  reset: () => void;
}

/** Runs `reset` in the render where `on` turns false, before it is drawn: what
 * was held while it was on never shows again. */
export function useResetWhenOff({ on, reset }: Switched): void {
  const [wasOn, setWasOn] = useState(on);
  if (wasOn !== on) {
    setWasOn(on);
    if (!on) {
      reset();
    }
  }
}
