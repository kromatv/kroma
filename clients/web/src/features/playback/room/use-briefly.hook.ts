import { useEffect, useState } from 'react';

/** `value` for `ms` after it came, then null until another takes its place.
 * Each new value starts the time again, even one that reads like the last. */
export function useBriefly<T>(value: T | null, ms: number): T | null {
  const [over, setOver] = useState<T | null>(null);
  useEffect(() => {
    if (value === null) {
      return undefined;
    }
    const timer = setTimeout(() => setOver(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return value === over ? null : value;
}
