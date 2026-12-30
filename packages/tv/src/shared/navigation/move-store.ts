import type { AnchorRect } from '@kromatv/ui/kit';
import {
  createStages,
  type Draw,
  type Scene,
  type Stages,
  settled,
  type Trip,
} from './move-stages';
import type { NavStack } from './nav-stack';
import { isPicture, isTitle, moveBetween, type ScreenMove } from './screen-moves';

type Step = (stack: NavStack) => NavStack;
type Box = AnchorRect | null;

/** Measures what the focus is on. */
type Look = (into: (box: Box) => void) => void;

interface Told {
  now: () => ScreenMove | null;
  subscribe: (heard: () => void) => () => void;
}

/** The move under way, told before React has drawn the next screen. */
export interface MoveStore extends Told {
  /** Takes `step` from the last stack asked for, and hands what to draw to `draw`, once or at each
   *  stage of the move. */
  take: (step: Step, draw: Draw) => void;
  /** Takes a `step` that leaves the screen in front where it is, once no move is under way. */
  beside: (step: Step, draw: Draw) => void;
  /** React has drawn `scene`. */
  drew: Draw;
  /** Has the picture of a title carry its page, for as long as it is mounted. */
  carry: (look: Look) => () => void;
}

function onceOnScreen(then: () => void): void {
  requestAnimationFrame(() => requestAnimationFrame(then));
}

function createTold(): Told & { tell: (move: ScreenMove | null) => void } {
  const heard = new Set<() => void>();
  let now: ScreenMove | null = null;
  return {
    now: () => now,
    subscribe: (hear) => {
      heard.add(hear);
      return () => {
        heard.delete(hear);
      };
    },
    tell: (move) => {
      now = move;
      for (const hear of heard) {
        hear();
      }
    },
  };
}

/** Finds the picture a move grows out of, and the one it goes back to. */
function createCarrier() {
  const boxes = new Map<string, AnchorRect>();
  let look: Look | null = null;

  const keep = (key: string, box: Box) => {
    if (!isPicture(box)) {
      return null;
    }
    boxes.set(key, box);
    return box;
  };

  const boxFor = ({ course, from, to }: ScreenMove, then: (box: Box) => void) => {
    if (look && course === 'deeper' && isTitle(to)) {
      look((box) => then(keep(to.key, box)));
    } else {
      then((look && course === 'back' && boxes.get(from.key)) || null);
    }
  };

  const carry: MoveStore['carry'] = (by) => {
    look = by;
    return () => {
      look = null;
    };
  };

  return { boxFor, carry };
}

function begin({ grow, shrink }: Stages, { box, course }: ScreenMove, trip: Trip): void {
  if (box) {
    onceOnScreen(() => (course === 'deeper' ? grow(trip) : shrink(trip)));
  } else {
    trip.draw(settled(trip.stack));
  }
}

/** The last stack asked for, and the last scene React has drawn. */
function createTrail(first: NavStack) {
  let asked = first;
  let drawn = settled(first);
  return {
    asked: () => asked,
    drawn: () => drawn,
    ask: (step: Step) => {
      asked = step(asked);
      return asked;
    },
    drew: (scene: Scene) => {
      drawn = scene;
    },
    isAtRest: () => drawn.stack === asked && drawn.front === asked.top && !drawn.left,
  };
}

type Trail = ReturnType<typeof createTrail>;

function createBeside(trail: Trail): { beside: MoveStore['beside']; atRest: () => void } {
  let waiting: (() => void)[] = [];

  const beside: MoveStore['beside'] = (step, draw) => {
    if (!trail.isAtRest()) {
      waiting.push(() => beside(step, draw));
      return;
    }
    const before = trail.asked();
    const stack = trail.ask(step);
    if (stack !== before) {
      draw(settled(stack));
    }
  };

  const atRest = () => {
    const ready = trail.isAtRest() ? waiting : [];
    waiting = waiting.slice(ready.length);
    ready.forEach((run) => run());
  };

  return { beside, atRest };
}

export function createMoveStore(first: NavStack): MoveStore {
  const { tell, ...told } = createTold();
  const { boxFor, carry } = createCarrier();
  const trail = createTrail(first);
  const { beside, atRest } = createBeside(trail);
  const stages = createStages((stack) => stack === trail.asked());

  const take: MoveStore['take'] = (step, draw) => {
    const { front } = trail.drawn();
    const stack = trail.ask(step);
    const move = moveBetween(front, stack.top);
    if (move) {
      boxFor(move, (box) => {
        tell({ ...move, box });
        begin(stages, { ...move, box }, { stack, from: front, draw });
      });
    } else {
      tell(null);
      draw(settled(stack));
    }
  };

  const drew = (scene: Scene) => {
    trail.drew(scene);
    stages.drew(scene);
    atRest();
  };

  return { ...told, carry, take, beside, drew };
}
