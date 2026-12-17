import { Platform } from 'react-native';

/** Whether pointer-only controls such as a rail's paging arrows show: never without a pointer. */
export function pointerControls(_wanted: boolean): boolean {
  return false;
}

/** Whether a scoped strip draws its edge fades: not where a finger scrolls it. */
export function keyedEdges(scoped: boolean): boolean {
  return scoped && Platform.isTV;
}

/** Whether a pointer-driven scroller reaches past its row for a lit tile's ring: never where a finger pans it. */
export function scrollerBleeds(): boolean {
  return false;
}

/** Whether a finger drives this device, so a focus nobody walked to draws no ring. */
export function fingersDrive(): boolean {
  return !Platform.isTV;
}
