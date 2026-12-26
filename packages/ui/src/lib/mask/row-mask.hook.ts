import type { ViewStyle } from 'react-native';
import type { RowFade } from './row-fade';

/** What the box that clips a row wears to dissolve its ends, rings and shadows included: a real mask, so whatever is truly behind the row shows. Nothing on native, where a `RowClip` wraps the row instead. */
export function useRowMask(_fade: Readonly<RowFade>): ViewStyle | null {
  return null;
}
