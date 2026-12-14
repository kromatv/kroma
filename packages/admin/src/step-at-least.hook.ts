import { BREAKPOINTS, type BreakpointName, useBreakpoint } from '@kromatv/ui/kit';

/** Whether the breakpoint in effect is `step` or a wider one. */
export function useStepAtLeast(step: BreakpointName): boolean {
  return BREAKPOINTS.indexOf(useBreakpoint()) >= BREAKPOINTS.indexOf(step);
}
