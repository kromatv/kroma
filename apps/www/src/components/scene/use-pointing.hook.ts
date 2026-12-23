import { useEffect, useState } from 'react';
import { Pointing } from '#site/lib/scene/pointing';

/** Follows the mouse over the whole window. A finger does not point: it scrolls. */
export function usePointing(): Pointing {
  const [pointing] = useState(() => new Pointing());
  useEffect(() => {
    const follow = ({ clientX, clientY, pointerType }: PointerEvent) => {
      if (pointerType === 'mouse') {
        pointing.point(clientX / innerWidth, clientY / innerHeight);
      }
    };
    addEventListener('pointermove', follow, { passive: true });
    return () => removeEventListener('pointermove', follow);
  }, [pointing]);
  return pointing;
}
