const RELEASE = () => undefined;

/** Keeps the focus ring above the views it reaches out of. Native has nothing
 *  to do: a plain view forms no stacking context there, so the focused
 *  control's own lift already orders it over its neighbours. */
export function createRingLift() {
  return { retain: (): (() => void) => RELEASE };
}
