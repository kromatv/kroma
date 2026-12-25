import { type ReactNode, useState } from 'react';
import { Animated, type ViewStyle } from 'react-native';
import type { StageCard } from '#ui/components/organisms/player/lib/stage-card';
import { CARD_MS } from '#ui/components/organisms/player/lib/panel-slide.hook';
import { ease } from '#ui/lib/motion/ease';

/** The settings card's corner radius, in canvas pixels. */
export const CARD_RADIUS = 72;

const pct = (fraction: number): `${number}%` => `${fraction * 100}%`;

/** The radius the picture's box rounds itself to: the browser box clips its own
 * child element. */
export function cardCorner(radius: number): number {
  return radius;
}

/** The stage's shrink progress. Never animated in a browser: the transform is a
 * CSS transition (see `zoomStyle`). */
export function useStageZoom(settingsShrink: boolean, _active: boolean): Animated.Value {
  const [zoom] = useState(() => new Animated.Value(settingsShrink ? 1 : 0));
  return zoom;
}

// A CSS transition: react-native-web has no native driver. By `transformOrigin`: a television
// shell scales its canvas, so a pixel is read at layout size while `onLayout` gives the scaled
// one.
/** The stage's transform onto the settings card. */
export function zoomStyle(
  _zoom: Animated.Value,
  card: StageCard,
  _width: number,
  shrink: boolean,
): ViewStyle {
  return {
    transformOrigin: `${pct(card.origin)} 50%`,
    transform: `scale(${shrink ? card.scale : 1})`,
    transitionProperty: 'transform',
    transitionDuration: `${CARD_MS}ms`,
    transitionTimingFunction: ease.out.css,
    // So the first frame of the shrink does not also promote the layer.
    willChange: 'transform',
  } as ViewStyle;
}

/** Nothing in a browser: the picture's box rounds its own corners. */
export function StageCornerMask(_props: Readonly<{ zoom: Animated.Value }>): ReactNode {
  return null;
}
