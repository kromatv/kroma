// Tab, spelled as a walk over the spatial navigator.
//
// Tab is not the right arrow. An arrow stops at the wall; Tab visits every
// control in order and turns the corner - at the end of a grid row it carries on
// at the START of the next one. Since the navigator owns the focus here (see
// `remote-transport.web`, where Tab stopped being the browser's second focus), Tab
// has to be said in the only vocabulary the navigator has, the four directions:
// step along the line, and when the line refuses, drop to the next one and
// rewind it to its edge.

import { type Direction, Directions } from '@kromatv/spatial-nav';
import type { FocusBox } from './focus-here';

/** How the walk watches the focus: a counter to tell a move from a refusal, and
 *  a box to tell one line from the next. */
export interface FocusProbe {
  seq: () => number;
  box: () => FocusBox | null;
}

type Send = (direction: Direction) => void;

// A line is thin: two controls are on the same one when their tops sit closer
// than half a control, which holds for a grid of equal tiles and for a row of
// mixed ones. The floor is for zero-height boxes, which is what a layout that
// has not been measured reports.
function sameLine(a: FocusBox, b: FocusBox): boolean {
  return Math.abs(a.top - b.top) < Math.max(4, Math.min(a.height, b.height) / 2);
}

// However long the line is; what it really rules out is a cycle.
const MAX_STEPS = 64;

// A move that reports whether the focus actually went anywhere: the navigator
// says nothing when a direction is refused, so the sequence is the only answer.
function stepper(send: Send, probe: FocusProbe) {
  return (direction: Direction) => {
    const was = probe.seq();
    send(direction);
    return probe.seq() !== was;
  };
}

interface Way {
  along: Direction;
  rewind: Direction;
  next: Direction;
  closer: (from: FocusBox, to: FocusBox) => boolean;
}

const FORWARD: Way = {
  along: Directions.RIGHT,
  rewind: Directions.LEFT,
  next: Directions.DOWN,
  closer: (from, to) => to.left < from.left,
};

const BACKWARD: Way = {
  along: Directions.LEFT,
  rewind: Directions.RIGHT,
  next: Directions.UP,
  closer: (from, to) => to.left > from.left,
};

// One control back along the line; whether there may be more of it to walk.
function rewound(send: Send, probe: FocusProbe, way: Way): boolean {
  const from = probe.box();
  if (!stepper(send, probe)(way.rewind)) {
    return false;
  }
  const to = probe.box();
  if (!from || !to) {
    return false;
  }
  if (sameLine(from, to)) {
    return way.closer(from, to);
  }
  // That step left the line - a sidebar, the row above - so the edge was the
  // control before it. Take the step back and stop.
  send(way.along);
  return false;
}

/** Move the focus one control along reading order; `back` for Shift+Tab. */
export function walkTab(send: Send, probe: FocusProbe, back = false): void {
  const way = back ? BACKWARD : FORWARD;
  const step = stepper(send, probe);
  // Along the line, or, once it has ended, on to the next one.
  if (step(way.along) || !step(way.next)) {
    return;
  }
  // The perpendicular move landed in the same COLUMN, not at the start of the
  // line, so walk back along the new line until it runs out of line to walk.
  let steps = MAX_STEPS;
  while (steps > 0 && rewound(send, probe, way)) {
    steps -= 1;
  }
}
