import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import type { CornerValue } from '#ui/core/tokens/layout';
import { useControlPart } from '#ui/lib/press/control-part';

interface ChosenFrameProps {
  /** The corner of the picture it is laid over. */
  radius: CornerValue;
}

/**
 * The accent frame of the tile that is the one chosen, laid over its picture
 * inside a <Focusable>. It gives way to the focus ring, which is the same
 * accent: a tile wears one frame at a time.
 */
function ChosenFrame({ radius }: Readonly<ChosenFrameProps>) {
  const ringed = useControlPart()?.ringed ?? false;
  return ringed ? null : <Box fill radius={radius} style={s.frame} />;
}

const s = styles({
  frame: { borderWidth: 3, borderColor: 'accent', pointerEvents: 'none' },
});

export type { ChosenFrameProps };
export { ChosenFrame };
