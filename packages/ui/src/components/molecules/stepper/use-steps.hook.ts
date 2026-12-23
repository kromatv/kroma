import { useState } from 'react';
import {
  type ChangeDetails,
  defineControl,
  type ReasonOf,
  typed,
  useControl,
} from '#ui/lib/control';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { isStepComplete, isStepReachable, seatOf, seekStep } from './step-order';

type Seats = { readonly steps: readonly string[]; readonly disabled: readonly string[] };

type Seated = Seats & { readonly value: string };

const seek = ({ steps, disabled }: Seats, from: number, delta: 1 | -1) =>
  seekStep(steps, { from, delta }, (step) => !disabled.includes(step));

function moveTo(now: Seated, at: number): { value?: string } {
  const key = now.steps[at];
  return key === undefined || key === now.steps[seatOf(now.steps, now.value)] ? {} : { value: key };
}

const stepFrom = (now: Seated, delta: 1 | -1) =>
  moveTo(now, seek(now, seatOf(now.steps, now.value), delta));

const stepsControl = defineControl('steps', {
  state: { value: '' },
  options: { steps: typed<readonly string[]>([]), disabled: typed<readonly string[]>([]) },
  actions: {
    next: (now) => stepFrom(now, 1),
    previous: (now) => stepFrom(now, -1),
    goTo: (now, step: string) =>
      now.disabled.includes(step) ? {} : moveTo(now, now.steps.indexOf(step)),
    reset: (now) => moveTo(now, 0),
  },
  reasons: [],
});

type StepperValueDetails = ChangeDetails<ReasonOf<typeof stepsControl>>;

interface StepperFlowOptions {
  value?: string;
  /** Where an uncontrolled flow opens. Defaults to the first step, and seeds
   *  how far the flow counts as having been. */
  defaultValue?: string;
  onValueChange?: (next: string, details: StepperValueDetails) => void;
  /** The steps that are done, when the caller keeps that itself. Left out, a
   *  step counts as done once the flow has been past it. */
  complete?: readonly string[];
  /** The steps a press may go to besides the done ones, when the caller keeps
   *  `complete` itself: a step the flow has been to and has not finished. */
  open?: readonly string[];
  /** Steps nothing may enter: skipped by `next`, `previous` and the arrow keys
   *  rather than stopped on. */
  disabled?: readonly string[];
}

interface StepperFlow {
  steps: readonly string[];
  value: string;
  index: number;
  count: number;
  first: boolean;
  last: boolean;
  canGoNext: boolean;
  canGoPrevious: boolean;
  next: () => void;
  previous: () => void;
  /** Goes to any step the flow holds, ahead of its furthest point included. */
  goTo: (step: string) => void;
  /** Back to the first step, forgetting how far the flow had been. */
  reset: () => void;
  complete: (step: string) => boolean;
  reachable: (step: string) => boolean;
}

function useFurthest(steps: readonly string[], opening: string) {
  const [visited, setVisited] = useState(() => seatOf(steps, opening));
  const hear = (next: string, { canceled, reason }: StepperValueDetails) => {
    if (!canceled) {
      setVisited((far) => (reason === 'reset' ? 0 : Math.max(far, steps.indexOf(next))));
    }
  };
  const reach = (index: number) => {
    if (index > visited) {
      setVisited(index);
    }
    return Math.max(visited, index);
  };
  return { hear, reach, forget: () => setVisited(0) };
}

const NO_STEPS: readonly string[] = [];

/** The wizard state machine, with no component around it: hand it the step ids
 *  in order. */
function useSteps(steps: readonly string[], options: StepperFlowOptions = {}): StepperFlow {
  const { value, disabled = NO_STEPS } = options;
  const defaultValue = options.defaultValue ?? steps[0] ?? '';
  const furthest = useFurthest(steps, value ?? defaultValue);
  const onValueChange = (next: string, details: StepperValueDetails) => {
    options.onValueChange?.(next, details);
    furthest.hear(next, details);
  };
  const [flow] = useControl(stepsControl, { value, defaultValue, onValueChange, steps, disabled });
  const index = seatOf(steps, flow.value);
  const progress = { ...options, steps, index, reached: furthest.reach(index) };

  const reset = useStableCallback(() => {
    if (index === 0) {
      furthest.forget();
    }
    flow.reset();
  });

  // `complete` and `reachable` are plain callbacks: a part reads them while it
  // renders, and a stable one would answer from the render before.
  return {
    steps,
    value: steps[index] ?? '',
    index,
    count: steps.length,
    first: index === 0,
    last: index === steps.length - 1,
    canGoNext: seek(flow, index, 1) !== -1,
    canGoPrevious: seek(flow, index, -1) !== -1,
    next: flow.next,
    previous: flow.previous,
    goTo: flow.goTo,
    reset,
    complete: (step) => isStepComplete(progress, step),
    reachable: (step) => isStepReachable(progress, step),
  };
}

export type { StepperFlow, StepperFlowOptions, StepperValueDetails };
export { useSteps };
