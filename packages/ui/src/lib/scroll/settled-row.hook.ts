import { startTransition, useEffect, useState } from 'react';

/** The row the focus last rested on for `settleMs`. */
export function useSettledRow(focused: number, settleMs: number): number {
  const [settled, setSettled] = useState(focused);
  useEffect(() => {
    if (settled === focused) {
      return undefined;
    }
    const timer = setTimeout(() => startTransition(() => setSettled(focused)), settleMs);
    return () => clearTimeout(timer);
  }, [focused, settled, settleMs]);
  return settled;
}
