import { View, type ViewStyle } from 'react-native';
import { motion } from '#ui/core/tokens';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { gradient } from '#ui/lib/style/css';
import { easedStops } from './eased';
import { MASK_OPAQUE } from './ramp';
import type { RowClipProps } from './row-fade';
import { type RowSides, useRowSides } from './row-sides.hook';
import { StableMaskedView } from './stable-masked-view.component';

const BAND: ViewStyle = { position: 'absolute', top: 0, bottom: 0 };
const WHOLE: ViewStyle = { flex: 1, backgroundColor: MASK_OPAQUE };

interface EndProps {
  side: keyof RowSides;
  fades: boolean;
  reach: number;
  depth: number;
}

function rampOf({ side, reach, depth }: Pick<EndProps, 'side' | 'reach' | 'depth'>): ViewStyle {
  const inwards = side === 'left' ? 'right' : 'left';
  const stops = easedStops(reach, depth).map(({ y, left }) => `rgba(0, 0, 0, ${1 - left}) ${y}px`);
  return gradient(`linear-gradient(to ${inwards}, ${stops.join(', ')})`);
}

// The ramp never changes: an end that is whole has an opaque sheet over its own.
function End({ side, fades, reach, depth }: Readonly<EndProps>) {
  return (
    <View style={[BAND, { [side]: 0, width: depth }, rampOf({ side, reach, depth })]}>
      <GlideView
        opacity={fades ? 0 : 1}
        ms={motion.duration.fast}
        easing={ease.out}
        style={WHOLE}
      />
    </View>
  );
}

/** A row in the box that clips it, its ends dissolved by a real mask, so whatever is truly behind the row shows. */
export function RowMask({ fade, style, children }: Readonly<RowClipProps>) {
  const { left, right } = useRowSides(fade);
  const { reach } = fade;
  const depth = reach + fade.ramp;
  const mask = (
    <>
      <End side="left" fades={left} reach={reach} depth={depth} />
      <View style={[BAND, { left: depth, right: depth, backgroundColor: MASK_OPAQUE }]} />
      <End side="right" fades={right} reach={reach} depth={depth} />
    </>
  );
  return (
    <StableMaskedView style={style} maskElement={mask}>
      {children}
    </StableMaskedView>
  );
}
