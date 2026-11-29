import type { TextDirection } from '@kromatv/i18n';
import { ANCHOR_GAP, type AnchorRect, type AnchorViewport } from '#ui/lib/anchor';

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
}

type Edge = 'top' | 'bottom' | 'left' | 'right';

const EDGE = 12;

const OPPOSITE: Record<Edge, Edge> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function edgeOf(side: AnchorSide, direction: TextDirection): Edge {
  if (side === 'top' || side === 'bottom') {
    return side;
  }
  return (side === 'start') === (direction === 'ltr') ? 'left' : 'right';
}

function roomAt(edge: Edge, trigger: AnchorRect, view: AnchorViewport): number {
  const room: Record<Edge, number> = {
    top: trigger.top,
    bottom: view.height - trigger.top - trigger.height,
    left: trigger.left,
    right: view.width - trigger.left - trigger.width,
  };
  return room[edge] - ANCHOR_GAP - EDGE;
}

function fittedEdge(
  edge: Edge,
  trigger: AnchorRect,
  { view, size }: { view: AnchorViewport; size: AnchorSize },
): Edge {
  const needed = edge === 'top' || edge === 'bottom' ? size.height : size.width;
  const here = roomAt(edge, trigger, view);
  const there = roomAt(OPPOSITE[edge], trigger, view);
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
  const { size } = at;
  if (edge === 'top' || edge === 'bottom') {
    const align = crossAlign(at.align, at.direction);
    return {
      left: lineUp({ from: trigger.left, length: trigger.width, size: size.width, align }),
      top:
        edge === 'top'
          ? trigger.top - ANCHOR_GAP - size.height
          : trigger.top + trigger.height + ANCHOR_GAP,
    };
  }
  return {
    left:
      edge === 'left'
        ? trigger.left - ANCHOR_GAP - size.width
        : trigger.left + trigger.width + ANCHOR_GAP,
    top: lineUp({ from: trigger.top, length: trigger.height, size: size.height, align: at.align }),
  };
}

function clamp(value: number, room: number): number {
  return Math.max(EDGE, Math.min(value, room - EDGE));
}

/**
 * Where a popup of `size` goes beside `trigger`: on `side`, or on the opposite
 * side when it does not fit there and the opposite has more room, lined up by
 * `align` and kept inside the viewport. `view` is null where nothing has been
 * measured: the popup then sits on its side with nothing flipped or clamped.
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
  const point = pointAt(fittedEdge(asked, trigger, { view, size: at.size }), trigger, at);
  return {
    left: clamp(point.left, view.width - at.size.width),
    top: clamp(point.top, view.height - at.size.height),
  };
}
