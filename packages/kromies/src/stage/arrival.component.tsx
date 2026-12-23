import { useFrame } from '@react-three/fiber';

/** Tells that the first frame is drawn. Written beside what loads, it waits with it. */
export function Arrival({ onArrival }: Readonly<{ onArrival: () => void }>) {
  useFrame(onArrival);
  return null;
}
