import {
  laterStep,
  readSetupStart,
  readSetupStep,
  type SetupStart,
  type SetupStep,
} from '#web/features/setup/setup-steps';

/** Where the address says a setup stands. */
export interface SetupSearch {
  step: SetupStep;
  start: SetupStart;
  /** The furthest step the owner has been to, `step` or a later one. */
  reached: SetupStep;
}

export function readSetupSearch(search: Record<string, unknown>): SetupSearch {
  const step = readSetupStep(search.step);
  return {
    step,
    start: readSetupStart(search.start),
    reached: laterStep(readSetupStep(search.reached), step),
  };
}
