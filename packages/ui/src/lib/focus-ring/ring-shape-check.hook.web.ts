import { useEffect } from 'react';
import { warnInDevelopment } from '../dev-warning';
import type { RingShapeInput } from './ring-shape-check.hook';

export type { RingShapeInput };

declare const process: { readonly env: { readonly NODE_ENV?: string } };

const flagged = new WeakSet<Element>();

function cornerless(node: HTMLElement): boolean {
  const radius = Number.parseFloat(getComputedStyle(node).borderTopLeftRadius);
  return Number.isNaN(radius) || radius <= 0;
}

function squareAroundPicture(node: unknown): node is HTMLElement {
  return node instanceof HTMLElement && node.querySelector('img') !== null && cornerless(node);
}

/** Flags, in development, a ring shown square around a picture: a tile whose
 *  art has a corner and whose control does not, wearing the ring on the
 *  control instead of on a `<FocusRing>` around the art. */
export function useRingShapeCheck({
  box,
  label,
  showRing,
  visible,
  hovered,
}: Readonly<RingShapeInput>): void {
  const shown = showRing && (visible || hovered);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' || !shown) {
      return;
    }
    const node = box.current;
    if (!squareAroundPicture(node) || flagged.has(node)) {
      return;
    }
    flagged.add(node);
    warnInDevelopment(
      `<Focusable label="${label ?? ''}"> draws a square ring around a picture. ` +
        'Wrap the art in <FocusRing> so the ring takes its corner and lights under the pointer.',
    );
  }, [box, shown, label]);
}
