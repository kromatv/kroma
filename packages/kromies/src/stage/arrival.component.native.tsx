import { Placed } from './placed.component';

/** Tells that there is something to draw. Written beside what loads, it waits with it. */
export function Arrival({ onArrival }: Readonly<{ onArrival: () => void }>) {
  return <Placed onPlaced={onArrival} />;
}
