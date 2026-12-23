import { useState } from 'react';
import { sameRect } from '#ui/lib/motion/glide-rect';
import type { LensRect } from './nav-pill-context';

/** The item the lens is on, and the box it takes there. */
export interface LensOwner {
  id: string;
  rect: LensRect | null;
}

/** The item the lens rests on, which the active one claims and a former one
 *  releases. */
export function useLensOwner() {
  const [owner, setOwner] = useState<LensOwner | null>(null);
  const claim = (id: string, rect: LensRect) => {
    setOwner((prev) => (prev?.id === id && sameRect(prev.rect, rect) ? prev : { id, rect }));
  };
  const release = (id: string) => {
    setOwner((prev) => (prev?.id === id ? null : prev));
  };
  return { owner, claim, release };
}
