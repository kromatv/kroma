/** The first step on from `from`, one way or the other, that `admits` lets in,
 *  as its place in `steps`. -1 when there is none. */
export function seekStep(
  steps: readonly string[],
  { from, delta }: { from: number; delta: 1 | -1 },
  admits: (step: string) => boolean,
): number {
  for (let at = from + delta; at >= 0 && at < steps.length; at += delta) {
    const step = steps[at];
    if (step !== undefined && admits(step)) {
      return at;
    }
  }
  return -1;
}

/** Where `value` is in `steps`, or the first place when it is none of them. */
export const seatOf = (steps: readonly string[], value: string) =>
  Math.max(0, steps.indexOf(value));

/** How far a flow is, and what its owner says of its steps. */
export interface StepProgress {
  steps: readonly string[];
  index: number;
  /** The furthest place the flow has been to. */
  reached: number;
  /** The steps that are done, when the owner keeps that itself. */
  complete?: readonly string[];
  open?: readonly string[];
  disabled?: readonly string[];
}

/** Whether `step` is done: its owner's word, else that the flow went past it. */
export function isStepComplete({ steps, reached, complete }: StepProgress, step: string): boolean {
  if (complete) {
    return complete.includes(step);
  }
  const at = steps.indexOf(step);
  return at !== -1 && at < reached;
}

/** Whether a press may go to `step`. */
export function isStepReachable(progress: StepProgress, step: string): boolean {
  const { steps, index, reached, complete, open = [], disabled = [] } = progress;
  const at = steps.indexOf(step);
  if (at === -1 || disabled.includes(step)) {
    return false;
  }
  return complete ? at === index || [...complete, ...open].includes(step) : at <= reached;
}
