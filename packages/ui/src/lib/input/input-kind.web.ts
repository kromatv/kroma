const FINGER_PANS =
  typeof globalThis.matchMedia === 'function' &&
  globalThis.matchMedia('(any-pointer: coarse)').matches;

/** Whether pointer-only controls such as a rail's paging arrows show: never without a pointer. */
export function pointerControls(wanted: boolean): boolean {
  return wanted;
}

/** Whether a scoped strip draws its edge fades: not where a finger scrolls it. */
export function keyedEdges(scoped: boolean): boolean {
  return scoped;
}

/** Whether a pointer-driven scroller reaches past its row for a lit tile's ring: never where a finger pans it. */
export function scrollerBleeds(): boolean {
  return !FINGER_PANS;
}

/** Whether a finger drives this device, so a focus nobody walked to draws no ring: in a browser the page's own pointer events tell. */
export function fingersDrive(): boolean {
  return false;
}
