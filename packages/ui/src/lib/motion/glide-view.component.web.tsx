import { View, type ViewStyle } from 'react-native';
import type { GlideViewProps } from './glide-view.component';

function transformOf({ x, y, scale }: Pick<GlideViewProps, 'x' | 'y' | 'scale'>) {
  if (x === undefined && y === undefined && scale === undefined) {
    return undefined;
  }
  const moved = [{ translateX: x ?? 0 }, { translateY: y ?? 0 }];
  return scale === undefined ? moved : [...moved, { scale }];
}

/** Native driver on native, a compositor CSS transition on the browser targets. */
export function GlideView({
  x,
  y,
  opacity,
  scale,
  ms,
  delay = 0,
  easing,
  still = false,
  style,
  children,
}: Readonly<GlideViewProps>) {
  const transform = transformOf({ x, y, scale });
  const motion = {
    opacity,
    transform,
    transitionProperty: transform ? 'transform, opacity' : 'opacity',
    transitionDuration: still ? '0ms' : `${ms}ms`,
    transitionDelay: still ? '0ms' : `${delay}ms`,
    transitionTimingFunction: easing.css,
  } as ViewStyle;
  return <View style={[style, motion]}>{children}</View>;
}
