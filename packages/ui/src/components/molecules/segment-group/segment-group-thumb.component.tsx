import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { sharedStyle, style, useStyleScope } from '#ui/core';
import type { Radius } from '#ui/core/tokens/layout';
import { MEASURED_ORIGIN } from '#ui/lib/motion/measured-origin';
import { type Box2D, GROUP_PAD } from './segment-group-context';

const THUMB = style({
  position: 'absolute',
  top: GROUP_PAD,
  bottom: GROUP_PAD,
  pointerEvents: 'none',
  bg: 'accentSoft',
});

const GLIDE = { duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false };

function useGlide(at: Box2D | null) {
  const [x] = useState(() => new Animated.Value(0));
  const [width] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  useEffect(() => {
    if (!at) {
      return;
    }
    if (!placed.current) {
      placed.current = true;
      x.setValue(at.x);
      width.setValue(at.width);
      return;
    }
    Animated.parallel([
      Animated.timing(x, { toValue: at.x, ...GLIDE }),
      Animated.timing(width, { toValue: at.width, ...GLIDE }),
    ]).start();
  }, [at, x, width]);
  return { x, width };
}

/** The fill behind the selected segment. One layer glides behind them all, which
 *  is why a segment paints no fill of its own. */
export function SegmentGroupThumb({ at, radius }: Readonly<{ at: Box2D | null; radius: Radius }>) {
  const scope = useStyleScope();
  const { x, width } = useGlide(at);
  if (!at) {
    return null;
  }
  return (
    <Animated.View
      style={[
        THUMB,
        MEASURED_ORIGIN,
        sharedStyle(`segment:thumb:${radius}`, { radius }, scope),
        { transform: [{ translateX: x }], width },
      ]}
    />
  );
}
