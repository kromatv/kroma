import { View } from 'react-native';
import type { RowClipProps } from './row-fade';
import { useRowMask } from './row-mask.hook';

/** The box that clips a row a remote moves, its ends dissolved where there is more behind them. */
export function RowClip({ fade, style, children }: Readonly<RowClipProps>) {
  return <View style={[style, useRowMask(fade)]}>{children}</View>;
}
