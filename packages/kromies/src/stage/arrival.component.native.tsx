import { useEffect } from 'react';

/** Tells that there is something to draw. Written beside what loads, it waits with it. */
export function Arrival({ onArrival }: Readonly<{ onArrival: () => void }>) {
  useEffect(onArrival, [onArrival]);
  return null;
}
