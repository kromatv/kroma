import { RING_ROOM } from '@kromatv/ui/kit';
import type { ViewStyle } from 'react-native';

/** A home rail's box: ring room above and below `tileHeight`, and `gutters` at its ends. */
export function railFrame(
  tileHeight: number,
  gutters: ViewStyle,
): { style: ViewStyle; contentStyle: ViewStyle } {
  return {
    style: { height: tileHeight + RING_ROOM * 2 },
    contentStyle: { ...gutters, paddingVertical: RING_ROOM },
  };
}
