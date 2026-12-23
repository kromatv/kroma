import { useEffect, useState } from 'react';

/** Counts the seconds given to `start` down to none, one each second. */
export function useCooldown(): [seconds: number, start: (seconds: number) => void] {
  const [seconds, setSeconds] = useState(0);
  const waiting = seconds > 0;

  useEffect(() => {
    if (!waiting) {
      return undefined;
    }
    const timer = setInterval(() => setSeconds((left) => Math.max(0, left - 1)), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  return [seconds, setSeconds];
}
