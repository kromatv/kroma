import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Platform } from 'react-native';
import type { StageCard } from '#ui/components/organisms/player/lib/stage-card';
import { CARD_MS } from '#ui/components/organisms/player/lib/panel-slide.hook';
import { style } from '#ui/core';
import { ease } from '#ui/lib/motion/ease';

/** The settings card's corner radius, in canvas pixels. */
export const CARD_RADIUS = 72;

// Android loses a video texture whose parent draws offscreen, which a rounded clip causes, and
// `transformOrigin` blanks the whole subtree. So a mask cuts the corners there, and a scale and a
// translate reach the card.
const ANDROID = Platform.OS === 'android';

// A black frame whose inner corners are the card's (inner radius = borderRadius - borderWidth).
// Always mounted: only its opacity moves.
const CORNER_MASK = style({
  position: 'absolute',
  start: -CARD_RADIUS,
  end: -CARD_RADIUS,
  top: -CARD_RADIUS,
  bottom: -CARD_RADIUS,
  borderWidth: CARD_RADIUS,
  borderColor: 'black',
  borderRadius: CARD_RADIUS * 2,
});

/** The radius the picture's box may round itself to: 0 where a rounded clip
 * would cost the video its surface, and the mask cuts the corners instead. */
export function cardCorner(radius: number): number {
  return ANDROID ? 0 : radius;
}

/** The stage's shrink progress, 0 full screen to 1 on the card. On the UI
 * thread: a scale is one of the two properties the native driver takes, and the
 * slowest box we support cannot spare a JS frame per frame. `active` is what
 * keeps a surface that does not scale from running it at all. */
export function useStageZoom(settingsShrink: boolean, active: boolean): Animated.Value {
  const [zoom] = useState(() => new Animated.Value(settingsShrink ? 1 : 0));
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const anim = Animated.timing(zoom, {
      toValue: settingsShrink ? 1 : 0,
      duration: CARD_MS,
      easing: ease.out.native,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [settingsShrink, active, zoom]);
  return zoom;
}

const between = (zoom: Animated.Value, from: number, to: number) =>
  zoom.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

// Under a native-driver transform `transformOrigin` blanks the whole subtree, so native scales
// about the middle and translates the rest. `stage-card` proves both land the same.
/** The stage's transform onto the settings card. */
export function zoomStyle(zoom: Animated.Value, card: StageCard, width: number, _shrink: boolean) {
  return {
    transform: [
      { translateX: between(zoom, 0, card.shift * width) },
      { scale: between(zoom, 1, card.scale) },
    ],
  };
}

/** The frame that cuts the card's corners over the picture. Every native
 * surface takes it: an AVPlayerLayer is not clipped by a rounded ancestor
 * either, so on Apple TV the card came out square-cornered. */
export function StageCornerMask({ zoom }: Readonly<{ zoom: Animated.Value }>): ReactNode {
  return <Animated.View style={[CORNER_MASK, { opacity: zoom }]} pointerEvents="none" />;
}
