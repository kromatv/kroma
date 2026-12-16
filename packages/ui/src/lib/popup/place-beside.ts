import type { TextDirection } from '@kromatv/i18n';
import {
  ANCHOR_GAP,
  type AnchorPlacement,
  type AnchorRect,
  type AnchorViewport,
} from '#ui/lib/popup/anchor';

/** The edge of its trigger a popup hangs off. `start` and `end` follow the
 *  text direction. */
export type AnchorSide = 'top' | 'bottom' | 'start' | 'end';

/** Which end of the trigger the popup lines up with along that edge. */
export type AnchorAlign = 'start' | 'center' | 'end';

export interface AnchorSize {
  width: number;
  height: number;
}

/** A popup's top-left corner, in viewport coordinates. */
export interface AnchorPoint {
  left: number;
  top: number;
}

interface BesideAt {
  size: AnchorSize;
  side: AnchorSide;
  align: AnchorAlign;
  direction: TextDirection;
  gap?: number;
}

/** What a popup whose height is not known yet is placed by: its width, the
 *  most height it may take, and the side and the end of the trigger it hangs
 *  from. Without a height there is no centre to line up with. */
export interface UnsizedBesideAt {
  width: number;
  maxHeight: number;
  side: AnchorSide;
  align: Exclude<AnchorAlign, 'center'>;
  direction: TextDirection;
  gap?: number;
}

interface Run {
  down: boolean;
  from: number;
}

type Edge = 'top' | 'bottom' | 'left' | 'right';

const EDGE = 12;
const MIN_ROOM = 160;

const OPPOSITE: Record<Edge, Edge> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function edgeOf(side: AnchorSide, direction: TextDirection): Edge {
  if (side === 'top' || side === 'bottom') {
    return side;
  }
  return (side === 'start') === (direction === 'ltr') ? 'left' : 'right';
}

function roomAt(
  edge: Edge,
  trigger: AnchorRect,
  { view, gap }: { view: AnchorViewport; gap: number },
): number {
  const room: Record<Edge, number> = {
    top: trigger.top,
    bottom: view.height - trigger.top - trigger.height,
    left: trigger.left,
    right: view.width - trigger.left - trigger.width,
  };
  return room[edge] - gap - EDGE;
}

function fittedEdge(
  edge: Edge,
  trigger: AnchorRect,
  { view, size, gap }: { view: AnchorViewport; size: AnchorSize; gap: number },
): Edge {
  const needed = edge === 'top' || edge === 'bottom' ? size.height : size.width;
  const here = roomAt(edge, trigger, { view, gap });
  const there = roomAt(OPPOSITE[edge], trigger, { view, gap });
  return here < needed && there > here ? OPPOSITE[edge] : edge;
}

function lineUp(at: { from: number; length: number; size: number; align: AnchorAlign }): number {
  if (at.align === 'center') {
    return at.from + (at.length - at.size) / 2;
  }
  return at.align === 'start' ? at.from : at.from + at.length - at.size;
}

function crossAlign(align: AnchorAlign, direction: TextDirection): AnchorAlign {
  if (align === 'center' || direction === 'ltr') {
    return align;
  }
  return align === 'start' ? 'end' : 'start';
}

function pointAt(edge: Edge, trigger: AnchorRect, at: BesideAt): AnchorPoint {
  const { size, gap = ANCHOR_GAP } = at;
  if (edge === 'top' || edge === 'bottom') {
    const align = crossAlign(at.align, at.direction);
    return {
      left: lineUp({ from: trigger.left, length: trigger.width, size: size.width, align }),
      top: edge === 'top' ? trigger.top - gap - size.height : trigger.top + trigger.height + gap,
    };
  }
  return {
    left: edge === 'left' ? trigger.left - gap - size.width : trigger.left + trigger.width + gap,
    top: lineUp({ from: trigger.top, length: trigger.height, size: size.height, align: at.align }),
  };
}

function clamp(value: number, room: number): number {
  return Math.max(EDGE, Math.min(value, room - EDGE));
}

/**
 * Where a popup of `size` goes beside `trigger`: on `side`, or on the opposite
 * side when it does not fit there and the opposite has more room, lined up by
 * `align` and kept inside the viewport, `gap` (ANCHOR_GAP unless given) away
 * from the trigger. `view` is null where nothing has been measured: the popup
 * then sits on its side with nothing flipped or clamped.
 */
export function placeBeside(
  trigger: AnchorRect,
  view: AnchorViewport | null,
  at: BesideAt,
): AnchorPoint {
  const asked = edgeOf(at.side, at.direction);
  if (!view) {
    return pointAt(asked, trigger, at);
  }
  const gap = at.gap ?? ANCHOR_GAP;
  const point = pointAt(fittedEdge(asked, trigger, { view, size: at.size, gap }), trigger, at);
  return {
    left: clamp(point.left, view.width - at.size.width),
    top: clamp(point.top, view.height - at.size.height),
  };
}

function runsOf(trigger: AnchorRect, at: UnsizedBesideAt & { gap: number }): readonly [Run, Run] {
  const bottomEdge = trigger.top + trigger.height;
  if (at.side === 'top' || at.side === 'bottom') {
    const below = { down: true, from: bottomEdge + at.gap };
    const above = { down: false, from: trigger.top - at.gap };
    return at.side === 'bottom' ? [below, above] : [above, below];
  }
  const fromTop = { down: true, from: trigger.top };
  const fromBottom = { down: false, from: bottomEdge };
  return at.align === 'start' ? [fromTop, fromBottom] : [fromBottom, fromTop];
}

function roomAlong(run: Run, view: AnchorViewport): number {
  return Math.max(0, run.down ? view.height - run.from - EDGE : run.from - EDGE);
}

function along(
  trigger: AnchorRect,
  view: AnchorViewport | null,
  at: UnsizedBesideAt & { gap: number },
): Pick<AnchorPlacement, 'top' | 'bottom' | 'maxHeight'> {
  const [asked, other] = runsOf(trigger, at);
  if (!view) {
    return { top: (asked.down ? asked : other).from, maxHeight: at.maxHeight };
  }
  const room = roomAlong(asked, view);
  const run = room < MIN_ROOM && roomAlong(other, view) > room ? other : asked;
  const maxHeight = Math.min(at.maxHeight, roomAlong(run, view));
  return run.down ? { top: run.from, maxHeight } : { bottom: view.height - run.from, maxHeight };
}

function across(
  trigger: AnchorRect,
  view: AnchorViewport | null,
  at: UnsizedBesideAt & { gap: number },
): number {
  const size = { width: at.width, height: 0 };
  const beside: BesideAt = { ...at, size };
  const asked = edgeOf(at.side, at.direction);
  if (!view) {
    return pointAt(asked, trigger, beside).left;
  }
  const edge = fittedEdge(asked, trigger, { view, size, gap: at.gap });
  return clamp(pointAt(edge, trigger, beside).left, view.width - at.width);
}

/**
 * Where a popup goes beside `trigger` before its height is known, so it is
 * placed on its first frame: it hangs from the edge nearest the trigger, by its
 * top or by its bottom, runs the other way where its own has little room, and
 * takes no more height than is left. A zero `gap` opens it at a point.
 */
export function placeBesideUnsized(
  trigger: AnchorRect,
  view: AnchorViewport | null,
  at: UnsizedBesideAt,
): AnchorPlacement {
  const placed = { ...at, gap: at.gap ?? ANCHOR_GAP };
  return { left: across(trigger, view, placed), ...along(trigger, view, placed), width: at.width };
}
