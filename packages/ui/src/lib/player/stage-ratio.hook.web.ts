// A television shell draws its chrome on a 1920x1080 canvas and CSS-scales the
// whole thing into whatever window it was given, so the window's shape is NOT
// the stage's: fitted into a short wide window the canvas keeps its own ratio
// and the window keeps a surround. The picture is letterboxed against the stage,
// so the stage is what gets measured. A transform does not change a ratio, so
// the on-screen box answers for the layout box.
//
// Measured here rather than through `onLayout`, which is a ResizeObserver under
// react-native-web: that first value only arrives with a frame. The read
// below is synchronous, so the first paint already has the picture's shape, and
// the observer is only there to keep it honest afterwards - a scrollbar arriving
// resizes the stage without resizing the window.
//
// The element is looked up again on every read: the stage can be remounted under
// us, and a held reference would go on measuring a detached node.

import { useEffect, useState } from 'react';
import { webDocument, webWindow } from '#ui/lib/dom/dom';

function ratioOf(stageId: string): number | null {
  const node = webDocument()?.getElementById(stageId);
  if (!node) {
    return null;
  }
  const rect = node.getBoundingClientRect();
  return rect.height > 0 ? rect.width / rect.height : null;
}

function observe(node: Element | null | undefined, read: () => void): ResizeObserver | null {
  if (!node || typeof ResizeObserver === 'undefined') {
    return null;
  }
  const observer = new ResizeObserver(read);
  observer.observe(node);
  return observer;
}

const isSame = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-4;

/** The stage's width / height, read off the element the chrome draws on. */
export function useStageRatio(stageId: string, measured: number): number {
  const [ratio, setRatio] = useState<number | null>(null);
  useEffect(() => {
    const win = webWindow();
    const read = () => {
      const next = ratioOf(stageId);
      if (next !== null) {
        setRatio((prev) => (isSame(prev, next) ? prev : next));
      }
    };
    read();
    win?.addEventListener('resize', read);
    const observer = observe(webDocument()?.getElementById(stageId), read);
    return () => {
      win?.removeEventListener('resize', read);
      observer?.disconnect();
    };
  }, [stageId]);
  return ratio ?? measured;
}
