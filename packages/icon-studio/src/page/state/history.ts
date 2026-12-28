import type { IconDesign } from '../../design/icon-design';

/** The design and the ones around it. `gesture` names what is being changed for
 *  as long as one drag or one word lasts, which undoes in one step. */
export interface History {
  past: readonly IconDesign[];
  design: IconDesign;
  future: readonly IconDesign[];
  gesture: string | null;
}

/** What a change sets, or how to work it out from the design as it is then. */
export type Change = Partial<IconDesign> | ((design: IconDesign) => Partial<IconDesign>);

interface Changed {
  kind: 'change';
  next: Change;
  gesture?: string | null;
}

export type Step = Changed | { kind: keyof typeof MOVES };

const KEPT = 200;

export const historyOf = (design: IconDesign): History => ({
  past: [],
  design,
  future: [],
  gesture: null,
});

function undone(history: History): History {
  const before = history.past.at(-1);
  return before
    ? {
        past: history.past.slice(0, -1),
        design: before,
        future: [history.design, ...history.future],
        gesture: null,
      }
    : history;
}

function redone(history: History): History {
  const [after, ...future] = history.future;
  return after
    ? { past: [...history.past, history.design], design: after, future, gesture: null }
    : history;
}

const MOVES = {
  undo: undone,
  redo: redone,
  settle: (history: History): History => ({ ...history, gesture: null }),
};

function changed(history: History, { next, gesture = null }: Omit<Changed, 'kind'>): History {
  const { past, design } = history;
  const goesOn = gesture !== null && gesture === history.gesture;
  return {
    past: goesOn ? past : [...past, design].slice(-KEPT),
    design: { ...design, ...(typeof next === 'function' ? next(design) : next) },
    future: [],
    gesture,
  };
}

export const stepped = (history: History, step: Step): History =>
  step.kind === 'change' ? changed(history, step) : MOVES[step.kind](history);
