import { Animated } from 'react-native';
import { Img } from '#ui/components/atoms/img';
import { styles } from '#ui/core';
import { GRADE, useDrift } from '#ui/lib/motion/splash-motion.hook';
import type { Size } from '#ui/lib/layout/size';

// At scale S the frame hides (S - 1) / 2 of the width on each side: raise the overscan with the
// travel.
const PAN_X = 0.06;
const PAN_Y = 0.04;
const ZOOM = 1.14;

const DRIFT_PX_PER_S = 6;

/** The share of the full pan a cover walks in `ms`, at one speed on any screen. */
export function travelShare({ width, height }: Size, ms: number): number {
  const span = Math.hypot(width * PAN_X * 2, height * PAN_Y * 2);
  return span ? Math.min(1, (DRIFT_PX_PER_S * ms) / 1000 / span) : 0;
}

interface SplashArtProps {
  url: string;
  box: Size;
  /** How long the cover is on screen, both dissolves included. */
  ms: number;
  fadeMs: number;
}

/** The artwork of one cover, drifting slowly under the grade. */
export function SplashArt({ url, box, ms, fadeMs }: Readonly<SplashArtProps>) {
  const share = travelShare(box, ms);
  const drift = useDrift({ x: PAN_X * share, y: PAN_Y * share, zoom: ZOOM, ms, ...box });
  return (
    <Animated.View style={[s.art, drift]}>
      <Img src={url} fill duration={fadeMs} position="50% 40%" style={GRADE} />
    </Animated.View>
  );
}

const s = styles({
  art: { absolute: true, top: 0, end: 0, bottom: 0, start: 0 },
});
