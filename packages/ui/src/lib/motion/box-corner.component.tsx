import { View, type ViewStyle } from 'react-native';
import { styles } from '#ui/core';
import { CORNER_LIP, type Corner, cornerOf, type RoundBox, roundnessAt, type Size } from './doors';
import type { Ease } from './ease';
import { GlideView } from './glide-view.component';

const RING = Math.SQRT2 - 1;

const s = styles({
  cap: { position: 'absolute', overflow: 'hidden' },
  ring: { position: 'absolute', borderColor: 'bg' },
});

interface BoxCornerProps {
  corner: Corner;
  box: RoundBox;
  open: boolean;
  size: Size;
  ms: number;
  easing: Ease;
}

function ringAt({ across, down }: Corner, side: number): ViewStyle {
  const thick = Math.ceil(side * RING) + CORNER_LIP;
  const reach = -(side / 2 + thick);
  return {
    top: reach,
    bottom: reach,
    start: reach,
    end: reach,
    borderWidth: thick,
    borderRadius: side + thick,
    transform: [{ translateX: (-across * side) / 2 }, { translateY: (-down * side) / 2 }],
  };
}

/** One rounded corner of a box that grows, in the colour of the page around it: a piece of ring that
 *  follows the corner, where a rounded clip would have the picture drawn again at every step. */
export function BoxCorner({ corner, box, open, size, ms, easing }: Readonly<BoxCornerProps>) {
  const round = roundnessAt(box, size);
  const side = round + CORNER_LIP;
  const place = open ? { left: 0, top: 0, ...size } : box;
  const at = cornerOf(corner, place, { size, side, scale: open ? 1 : box.radius / round });
  const cap = {
    width: side,
    height: side,
    top: (size.height - side) / 2,
    start: (size.width - side) / 2,
  };

  return (
    <GlideView {...at} ms={ms} easing={easing} style={[s.cap, cap]}>
      <View style={[s.ring, ringAt(corner, side)]} />
    </GlideView>
  );
}

export type { BoxCornerProps };
