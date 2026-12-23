import { useEffect, useState } from 'react';
import { useChanged } from './use-changed.hook';

/** The whole seconds left, from `from` down to 0 while `running`, and full again each
 *  time it starts or stops. */
export function useCountdown({ from, running }: { from: number; running: boolean }): number {
  const [secondsLeft, setSecondsLeft] = useState(from);
  useChanged(running, () => setSecondsLeft(from));
  useEffect(() => {
    if (!running) {
      return undefined;
    }
    const tick = setInterval(() => setSecondsLeft((left) => Math.max(0, left - 1)), 1000);
    return () => clearInterval(tick);
  }, [running]);
  return secondsLeft;
}
