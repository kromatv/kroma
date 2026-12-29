import { useEffect, useState } from 'react';

/** True two frames after `ready`, once what it drew has been painted: a transition has then a place
 *  to start from. */
export function usePainted({ ready }: Readonly<{ ready: boolean }>): boolean {
  const [painted, setPainted] = useState(false);
  if (!ready && painted) {
    setPainted(false);
  }
  useEffect(() => {
    if (!ready) {
      return undefined;
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setPainted(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  return painted;
}
