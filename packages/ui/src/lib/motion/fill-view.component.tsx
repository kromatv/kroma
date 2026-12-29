import { useEffect, useRef, useState } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useDirection } from '#ui/lib/language/direction';
import { MovingView } from './animated-host';
import { ease } from './ease';
import { settle } from './settle';

export interface FillViewProps {
  /** How long it takes to fill, in ms. No time at all is full from the start. */
  ms: number;
  style?: StyleProp<ViewStyle>;
}

/** A bar that fills once from its start edge, without a script writing its frames. */
export function FillView({ ms, style }: Readonly<FillViewProps>) {
  const transformOrigin = useDirection() === 'rtl' ? 'right' : 'left';
  const from = ms === 0 ? 1 : 0;
  const [filled] = useState(() => new Animated.Value(from));
  const rest = useRef<number | null>(from);
  useEffect(() => settle(filled, rest, { to: 1, ms, easing: ease.linear }), [filled, ms]);

  return <MovingView style={[style, { transformOrigin, transform: [{ scaleX: filled }] }]} />;
}
