// Tab visits every control in order and carries on at the start of the next line, where an arrow
// stops at the wall. The navigator only knows four directions: step along the line, and when it
// refuses, go to the next one and rewind.

import { type Direction, Directions } from '@kromatv/spatial-nav';
import type { FocusBox } from './focus-here';

/** How the walk watches the focus: a counter to tell a move from a refusal, and
 *  a box to tell one line from the next. */
export interface FocusProbe {
  seq: () => number;
  box: () => FocusBox | null;
}

type Send = (direction: Direction) => void;

// Two controls share a line when their tops sit closer than half a control. The floor is for boxes
// not measured yet.
function sameLine(a: FocusBox, b: FocusBox): boolean {
  return Math.abs(a.top - b.top) < Math.max(4, Math.min(a.height, b.height) / 2);
}

// Rules out a cycle.
const MAX_STEPS = 64;

// The navigator says nothing when it refuses a direction, so the sequence is the only answer.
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
  // That step left the line, so the edge was the control before it.
  send(way.along);
  return false;
}

/** Move the focus one control along reading order; `back` for Shift+Tab. */
export function walkTab(send: Send, probe: FocusProbe, back = false): void {
  const way = back ? BACKWARD : FORWARD;
  const step = stepper(send, probe);
  if (step(way.along) || !step(way.next)) {
    return;
  }
  // The move landed in the same column, not at the start of the line.
  let steps = MAX_STEPS;
  while (steps > 0 && rewound(send, probe, way)) {
    steps -= 1;
  }
}
