import { useState } from 'react';
import { View, type ViewStyle } from 'react-native';
import { sharedStyle, type StyleScope, useStyleScope } from '#ui/core';
import { ease } from './ease';
import type { GlideBoxProps, GlideRect } from './glide-box-types';
import { sameRect } from './glide-rect';
import { MEASURED_ORIGIN } from './measured-origin';

interface Travel {
  entering: boolean;
  slideX: boolean;
  durationMs: number;
}

function travelStyle({ entering, slideX, durationMs }: Travel, scope: StyleScope) {
  const travelling = slideX ? 'transform, width, opacity' : 'left, top, width, height, opacity';
  return sharedStyle(
    `glide-box:${entering}:${slideX}:${durationMs}`,
    {
      transitionProperty: entering ? 'opacity' : travelling,
      transitionDuration: `${durationMs}ms`,
      transitionTimingFunction: ease.glide.css,
    },
    scope,
  );
}

function useLastRect(rect: GlideRect | null) {
  const [last, setLast] = useState<GlideRect | null>(null);
  const [entering, setEntering] = useState(true);
  if (rect !== null && !sameRect(rect, last)) {
    setLast(rect);
    setEntering(last === null);
  }
  return { box: rect ?? last, entering };
}

/** A box that travels to each rect it is given and fades out on null. */
export function GlideBox({
  rect,
  durationMs,
  slideX = false,
  style,
  children,
}: Readonly<GlideBoxProps>) {
  const scope = useStyleScope();
  const { box, entering } = useLastRect(rect);
  if (!box) {
    return null;
  }
  const motion = travelStyle({ entering, slideX, durationMs }, scope);
  const place: ViewStyle = slideX ? { transform: `translateX(${box.x}px)` } : { left: box.x };
  const size = { top: box.y, width: box.width, height: box.height, opacity: rect ? 1 : 0 };
  return <View style={[style, MEASURED_ORIGIN, motion, place, size]}>{children}</View>;
}
