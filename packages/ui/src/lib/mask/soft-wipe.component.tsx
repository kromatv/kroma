import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { gradient } from '#ui/lib/style/css';
import { easedStops } from './eased';
import { MASK_OPAQUE } from './ramp';
import { StableMaskedView } from './stable-masked-view.component';

export interface SoftWipeProps {
  /** How far, in px, the edge takes to go from nothing to whole. */
  soft: number;
  /** The side the edge is on. */
  side: 'left' | 'right';
  children: ReactNode;
}

/** Whether a picture as wide as the page can come over another with a soft edge here. */
export { GPU_MASKS as SOFT_WIPES } from './gpu-masks';

function edgeOf({ soft, side }: Readonly<Omit<SoftWipeProps, 'children'>>): ViewStyle {
  const ramp = easedStops(0, soft).map(({ y, left }) => `rgba(0, 0, 0, ${1 - left}) ${y}px`);
  return gradient(`linear-gradient(to ${side === 'left' ? 'right' : 'left'}, ${ramp.join(', ')})`);
}

/** A page-wide layer that reaches `soft` px past one side of the page and thins out to nothing there. */
export function SoftWipe({ soft, side, children }: Readonly<SoftWipeProps>) {
  const mask = (
    <View style={[s.mask, side === 'right' && s.flipped]}>
      <View style={[{ width: soft }, edgeOf({ soft, side })]} />
      <View style={s.whole} />
    </View>
  );
  const reach = side === 'left' ? { left: -soft } : { right: -soft };
  return (
    <StableMaskedView
      style={[StyleSheet.absoluteFill, reach]}
      contentStyle={StyleSheet.absoluteFill}
      maskElement={mask}
    >
      {children}
    </StableMaskedView>
  );
}

const s = StyleSheet.create({
  mask: { flex: 1, flexDirection: 'row' },
  flipped: { flexDirection: 'row-reverse' },
  whole: { flex: 1, backgroundColor: MASK_OPAQUE },
});
