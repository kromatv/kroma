import type { ScrollExtent } from '#ui/lib/scroll/use-scroll-extent.hook';

/** How near the end, in px, still counts as reading the newest row. */
const LIVE_EDGE = 24;

/** The view as it was just before rows arrived above it. */
interface Held {
  offset: number;
  content: number;
}

/** What the scroller knew, what it is told now, and how it is set to behave. */
interface Step {
  seen: Readonly<ScrollExtent>;
  extent: Readonly<ScrollExtent>;
  following: boolean;
  held: Held | null;
  autoScroll: boolean;
}

/** What a step leaves: where to scroll to, if anywhere, and the state after it. */
interface Settled {
  target: number | null;
  following: boolean;
  held: Held | null;
}

/** The offset that shows the end. */
function endOf(extent: Readonly<ScrollExtent>): number {
  return Math.max(0, extent.content - extent.viewport);
}

/** Whether the view shows the newest row. */
function atEnd(extent: Readonly<ScrollExtent>): boolean {
  return endOf(extent) - extent.offset <= LIVE_EDGE;
}

function measured(extent: Readonly<ScrollExtent>): boolean {
  return extent.content > 0 && extent.viewport > 0;
}

function scrolled({ seen, extent, following, held, autoScroll }: Step): Settled {
  const towardEnd = following && extent.offset >= seen.offset;
  return { target: null, following: autoScroll && (atEnd(extent) || towardEnd), held };
}

function resizedTo({ seen, extent, following, held, autoScroll }: Step): Settled {
  const kept = held === null ? null : held.offset + extent.content - held.content;
  const target = kept ?? (following ? endOf(extent) : null);
  return {
    target: target === extent.offset ? null : target,
    following: following && (autoScroll || !measured(extent)),
    held: extent.content === seen.content ? held : null,
  };
}

/**
 * One report of the transcript's scroll view, settled. A resize keeps the rows
 * the reader was looking at in place when older ones arrived above them, and
 * otherwise shows the end while the view follows it; the view follows until it
 * has opened, and after that only under `autoScroll`. A scroll keeps it
 * following at the end and while it moves toward it: moving away is the reader
 * letting go.
 */
function settle(step: Step): Settled {
  const moved =
    step.seen.content !== step.extent.content || step.seen.viewport !== step.extent.viewport;
  return moved ? resizedTo(step) : scrolled(step);
}

export type { Held, Settled, Step };
export { atEnd, endOf, LIVE_EDGE, settle };
