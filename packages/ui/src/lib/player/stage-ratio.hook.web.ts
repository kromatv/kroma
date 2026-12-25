// A shell scales its canvas into the window, so the window's shape is not the stage's. Read at
// once, where `onLayout` waits for a frame. The element is looked up on every read, as the stage
// can be mounted again.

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
