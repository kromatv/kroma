import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import type { Ease } from './ease';
import { settle } from './settle';

/** A view whose translation, scale and opacity glide to new values. */
export interface GlideViewProps {
  x?: number;
  y?: number;
  opacity?: number;
  scale?: number;
  ms: number;
  /** How long it stays where it is before it leaves, in ms. */
  delay?: number;
  easing: Ease;
  /** Jump with no transition, for a gesture driving the value. */
  still?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

type Glide = Required<Pick<GlideViewProps, 'ms' | 'delay' | 'easing' | 'still'>>;

function useGlide(target: number, { ms, delay, easing, still }: Glide): Animated.Value {
  const [value] = useState(() => new Animated.Value(target));
  const rest = useRef<number | null>(target);
  useEffect(() => {
    settle(value, rest, { to: target, ms: still ? 0 : ms, delay, easing });
  }, [value, target, ms, delay, easing, still]);
  return value;
}

/** Native driver on native, a compositor CSS transition on the browser targets. */
export function GlideView({
  x = 0,
  y = 0,
  opacity = 1,
  scale = 1,
  ms,
  delay = 0,
  easing,
  still = false,
  style,
  children,
}: Readonly<GlideViewProps>) {
  const glide = { ms, delay, easing, still };
  const tx = useGlide(x, glide);
  const ty = useGlide(y, glide);
  const op = useGlide(opacity, glide);
  const sc = useGlide(scale, glide);
  const transform = [{ translateX: tx }, { translateY: ty }, { scale: sc }];
  return <Animated.View style={[style, { opacity: op, transform }]}>{children}</Animated.View>;
}
