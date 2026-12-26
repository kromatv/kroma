import { useState } from 'react';
import type { ViewStyle } from 'react-native';
import { sharedStyle, useStyleScope } from '#ui/core';
import { motion } from '#ui/core/tokens';
import { useDirection } from '#ui/lib/language/direction';
import { ease } from '#ui/lib/motion/ease';
import { easedStops } from './eased';
import type { RowFade } from './row-fade';

const GLIDE = {
  transitionProperty: 'mask-size, mask-position',
  transitionDuration: `${motion.duration.fast}ms`,
  transitionTimingFunction: ease.out.css,
};

function ramps(reach: number, depth: number): string {
  const stops = easedStops(reach, depth).map(({ y, left }) => ({
    ink: `rgba(0, 0, 0, ${Number((1 - left).toFixed(3))})`,
    at: `${Math.round(y)}px`,
  }));
  const rise = stops.map(({ ink, at }) => `${ink} ${at}`);
  const fall = stops.reverse().map(({ ink, at }) => `${ink} calc(100% - ${at})`);
  return `linear-gradient(90deg, ${[...rise, ...fall].join(', ')})`;
}

interface Sides {
  left: boolean;
  right: boolean;
}

// The ramps never change: a side that is whole has its own slid out of the box.
function slid({ left, right }: Sides, depth: number) {
  const before = left ? 0 : depth;
  const after = right ? 0 : depth;
  return {
    maskPosition: `${-before}px 0`,
    maskSize: `calc(100% + ${before + after}px) 100%`,
  };
}

/** What the box that clips a row wears to dissolve its ends, rings and shadows included: a real mask, so whatever is truly behind the row shows. None until the row first fades. */
export function useRowMask({ start, end, reach, ramp }: Readonly<RowFade>): ViewStyle | null {
  const scope = useStyleScope();
  const ltr = useDirection() === 'ltr';
  const [worn, setWorn] = useState(false);
  if ((start || end) && !worn) {
    setWorn(true);
  }
  const depth = reach + ramp;
  const place = slid(ltr ? { left: start, right: end } : { left: end, right: start }, depth);
  const maskImage = worn ? ramps(reach, depth) : 'none';
  return sharedStyle(
    `row-mask:${worn}:${reach}:${place.maskPosition}:${place.maskSize}`,
    { ...GLIDE, ...place, maskImage },
    scope,
  );
}
