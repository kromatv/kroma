import type { ReactNode } from 'react';
import { View } from 'react-native';
import { styles } from '#ui/core';
import { BoxCorner } from './box-corner.component';
import { type Corner, doorsOver, type RoundBox, type Size } from './doors';
import type { Ease } from './ease';
import { GlideView } from './glide-view.component';

const MELT_MS = 200;

const CORNERS: readonly Corner[] = [
  { across: -1, down: -1 },
  { across: 1, down: -1 },
  { across: -1, down: 1 },
  { across: 1, down: 1 },
];

const s = styles({
  layer: { fill: true },
  door: { fill: true, overflow: 'hidden' },
});

interface GrowViewProps {
  /** The box it grows out of and shrinks back into, in its own px. Its corners grow with it, and
   *  fill as it reaches its full size. */
  box: RoundBox;
  /** Whether it is at its full size, or over `box`. */
  open: boolean;
  /** The size it is laid out at, in px. */
  size: Size;
  ms: number;
  easing: Ease;
  /** One picture that fills it. */
  children: ReactNode;
}

function Corners(props: Readonly<Omit<GrowViewProps, 'children'>>) {
  const { open, ms, easing } = props;
  const melt = open ? { opacity: 0, ms: MELT_MS, delay: ms - MELT_MS } : { opacity: 1, ms: 0 };
  return (
    <GlideView {...melt} easing={easing} style={s.layer}>
      {CORNERS.map((corner) => (
        <BoxCorner key={`${corner.across} ${corner.down}`} corner={corner} {...props} />
      ))}
    </GlideView>
  );
}

/** A picture that grows out of a box of another shape until it fills its own, and back, over the
 *  page's own ground. Nothing is cut, laid out or drawn again on the way: two square windows and
 *  the picture move, which any television does on its graphics chip. */
export function GrowView({ box, open, size, ms, easing, children }: Readonly<GrowViewProps>) {
  const at = doorsOver(open ? { left: 0, top: 0, ...size } : box, size);
  const glide = { ms, easing };

  return (
    <View style={s.layer}>
      <GlideView {...at.near} {...glide} style={s.door}>
        <GlideView {...at.far} {...glide} style={s.door}>
          <GlideView {...at.picture} {...glide} style={s.layer}>
            {children}
          </GlideView>
        </GlideView>
      </GlideView>
      <Corners box={box} open={open} size={size} {...glide} />
    </View>
  );
}

export type { GrowViewProps };
