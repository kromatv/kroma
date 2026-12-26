import { useContext } from 'react';
import { View } from 'react-native';
import { keyedEdges } from '#ui/lib/input/input-kind';
import { OnGround } from './on-ground';
import { RowCover } from './row-cover.component';
import type { RowClipProps } from './row-fade';
import { RowMask } from './row-mask.component';

/** The box that clips a row a remote moves, its ends dissolved where there is more behind them: under a cover on the ground colour, by a mask over anything else. */
export function RowClip(props: Readonly<RowClipProps>) {
  const onGround = useContext(OnGround);
  const { fade, style, children } = props;
  const fades = keyedEdges(true);
  if (fades && !onGround) {
    return <RowMask {...props} />;
  }
  return (
    <>
      <View style={style}>{children}</View>
      {fades ? <RowCover {...fade} /> : null}
    </>
  );
}
