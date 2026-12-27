import { use, useSyncExternalStore } from 'react';
import { breakpointIndex } from './breakpoint';
import { breakpointBits, type Responsive, stepAt, valueAt } from './breakpoint-cascade';
import { BreakpointIndexContext, useStyleScope } from './style-context';
import { BREAKPOINTS, type BreakpointName } from './tokens';

const EMPTY_SUBSCRIBE = () => () => {};
export function useBreakpoint(): BreakpointName {
  return BREAKPOINTS[useBreakpointIndex()] as BreakpointName;
}
export function useBreakpointIndex(): number {
  const { breakpoints } = useStyleScope();
  const at = use(BreakpointIndexContext);
  return at < 0 ? breakpointIndex(breakpoints) : at;
}
export function useBreakpointStep(mask: number): number {
  const { breakpoints } = useStyleScope();
  const read = () => stepAt(mask, breakpointIndex(breakpoints));
  return useSyncExternalStore(breakpoints?.subscribe ?? EMPTY_SUBSCRIBE, read, read);
}

/** The value for the width here, for what no style can say: how many columns, how
 *  many titles, which layout. `useResponsive({ base: 1, md: 3 })` is 1 on a
 *  phone and 3 from a tablet up; a style takes the same object as its value. */
export function useResponsive<T>(value: Responsive<T>): T {
  return valueAt(value, useBreakpointStep(breakpointBits(value)));
}
