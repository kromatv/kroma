import { RING_ROOM } from '#ui/core/tokens';
import { nearestOffset, pageOffset } from '#ui/lib/scroll/scroll-offsets';
import type { ScrollAxis, ScrollExtent } from '#ui/lib/scroll/use-scroll-extent.hook';

type Reveal = 'start' | 'nearest';

/** How a scroller rests what it shows: `lead` is the top padding of its content. */
interface Resting {
  axis: ScrollAxis;
  mode: Reveal;
  lead: number;
  offsetFromStart: number;
}

/** Where a page or a rail lands to show the item standing at `top`. A rail's
 *  content is padded by the ring's room, so every item measures that much
 *  further in, and it has no first row to show whole. */
function revealOffset(
  { axis, mode, lead, offsetFromStart }: Resting,
  { top, size }: Readonly<{ top: number; size: number }>,
  { offset, viewport, content }: ScrollExtent,
): number {
  const ringed = offsetFromStart + RING_ROOM;
  if (mode === 'nearest') {
    return nearestOffset({ top, size, current: offset, margin: ringed, viewport, content });
  }
  return axis === 'x'
    ? pageOffset({ top, offsetFromStart: ringed, viewport, content })
    : pageOffset({ top, size, lead, offsetFromStart, viewport, content });
}

export type { Resting, Reveal };
export { revealOffset };
