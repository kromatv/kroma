import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { MASK_OPAQUE, RAMP } from './ramp';

/** Transparent to opaque over the height of a ramp, for a mask. */
function FadeIn({ id }: Readonly<{ id: string }>) {
  return (
    <Svg width="100%" height={RAMP}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor={MASK_OPAQUE} stopOpacity={0} />
          <Stop offset={1} stopColor={MASK_OPAQUE} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={RAMP} fill={`url(#${id})`} />
    </Svg>
  );
}

interface FadeOutProps {
  id: string;
  inset: number;
  color: string;
}

/** `color` whole down to `inset`, then gone over the height of a ramp. */
function FadeOut({ id, inset, color }: Readonly<FadeOutProps>) {
  const height = inset + RAMP;
  return (
    <Svg width="100%" height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
          <Stop offset={inset / height} stopColor={color} stopOpacity={1} />
          <Stop offset={1} stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

export { FadeIn, FadeOut };
