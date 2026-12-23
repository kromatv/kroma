// The geometry of the segmented seek track: one segment per chapter with a gap
// between, so a moment doesn't map to a pixel via a single percentage: every
// converter (playhead, storyboard preview, drag) must agree on the same mapping.

import { clamp01 } from './fmt';

/** Just enough of a chapter to lay one out. */
interface TrackSegment {
  startMs: number;
  endMs: number;
}

const SEGMENT_GAP = 4;

const spanOf = (seg: TrackSegment) => Math.max(1, seg.endMs - seg.startMs);

/** Each segment's width in px: the track's width, less the gaps, shared out in
 * proportion to how long each chapter runs. This is what the layout produces
 * from `flex={span}`, computed here so the maths can be checked without one. */
function segmentWidths(segs: readonly TrackSegment[], trackWidth: number): number[] {
  if (segs.length === 0) {
    return [];
  }
  const total = segs.reduce((sum, seg) => sum + spanOf(seg), 0);
  const content = Math.max(0, trackWidth - SEGMENT_GAP * (segs.length - 1));
  return segs.map((seg) => (content * spanOf(seg)) / total);
}

/** How much of a segment lies before `ms`, from 0 to 1. */
function shareBefore(ms: number, seg: TrackSegment): number {
  return clamp01((ms - seg.startMs) / spanOf(seg));
}

interface PlacedSegment {
  seg: TrackSegment;
  left: number;
  width: number;
}

function placeSegments(segs: readonly TrackSegment[], trackWidth: number): PlacedSegment[] {
  if (trackWidth <= 0) {
    return [];
  }
  const widths = segmentWidths(segs, trackWidth);
  let next = 0;
  return segs.map((seg, at) => {
    const left = next;
    const width = widths[at] ?? 0;
    next += width + SEGMENT_GAP;
    return { seg, left, width };
  });
}

/** Where a moment in the film sits on the track, in px from its left edge. */
function offsetAt(ms: number, segs: readonly TrackSegment[], trackWidth: number): number {
  const placed = placeSegments(segs, trackWidth);
  const holder = placed.find(({ seg }) => ms <= seg.startMs || ms <= seg.endMs);
  if (holder) {
    return holder.left + holder.width * shareBefore(ms, holder.seg);
  }
  return placed.length > 0 ? trackWidth : 0;
}

/** The inverse: the moment under a pixel. A press in a gap lands on the start of
 * the segment after it, which is the chapter boundary the user aimed at. */
function msAtOffset(x: number, segs: readonly TrackSegment[], trackWidth: number): number {
  const placed = placeSegments(segs, trackWidth);
  const holder = placed.find(({ left, width }) => x <= left + width) ?? placed.at(-1);
  if (!holder) {
    return 0;
  }
  const { seg, left, width } = holder;
  const share = width > 0 ? clamp01((x - left) / width) : 0;
  return seg.startMs + share * spanOf(seg);
}

export type { TrackSegment };
export { msAtOffset, offsetAt, SEGMENT_GAP, segmentWidths, shareBefore, spanOf };
