import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { easedStops } from './eased';
import { GPU_MASKS } from './gpu-masks';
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
export const SOFT_WIPES = GPU_MASKS;

function Edge({ soft, side }: Readonly<Omit<SoftWipeProps, 'children'>>) {
  const [from, to] = side === 'left' ? [soft, 0] : [0, soft];
  return (
    <Svg width={soft} height="100%">
      <Defs>
        <LinearGradient
          id="soft-wipe"
          x1={from}
          y1="0"
          x2={to}
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          {easedStops(0, 1).map(({ y, left }) => (
            <Stop key={y} offset={y} stopColor={MASK_OPAQUE} stopOpacity={left} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={soft} height="100%" fill="url(#soft-wipe)" />
    </Svg>
  );
}

/** A page-wide layer that reaches `soft` px past one side of the page and thins out to nothing there. */
export function SoftWipe({ soft, side, children }: Readonly<SoftWipeProps>) {
  const mask = (
    <View style={[s.mask, side === 'right' && s.flipped]}>
      <Edge soft={soft} side={side} />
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
