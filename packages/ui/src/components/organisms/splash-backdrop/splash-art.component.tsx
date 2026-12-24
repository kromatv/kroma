import { Animated } from 'react-native';
import { Img } from '#ui/components/atoms/img';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { GRADE, useDrift } from '#ui/lib/motion/splash-motion.hook';

// How far the artwork travels under the frame, as a fraction of the viewport,
// and the overscan that keeps an edge out of the picture while it does. At
// scale S the frame hides (S - 1) / 2 of the width on each side, so raising the
// travel means raising the overscan with it.
const PAN_X = 0.06;
const PAN_Y = 0.04;
const ZOOM = 1.14;

const DRIFT_PX_PER_S = 6;

/** The room a cover is drawn in, in points. */
export interface SplashBox {
  width: number;
  height: number;
}

/** The share of the full pan a cover walks in `ms`, at one speed on any screen. */
export function travelShare({ width, height }: SplashBox, ms: number): number {
  const span = Math.hypot(width * PAN_X * 2, height * PAN_Y * 2);
  return span ? Math.min(1, (DRIFT_PX_PER_S * ms) / 1000 / span) : 0;
}

interface SplashArtProps {
  url: string;
  box: SplashBox;
  /** How long the cover is on screen, both dissolves included. */
  ms: number;
  fadeMs: number;
}

/** The artwork of one cover, drifting slowly under the grade. */
export function SplashArt({ url, box, ms, fadeMs }: Readonly<SplashArtProps>) {
  const s = useStyles(sDefinition);
  const share = travelShare(box, ms);
  const drift = useDrift({ x: PAN_X * share, y: PAN_Y * share, zoom: ZOOM, ms, ...box });
  return (
    <Animated.View style={[s.art, drift]}>
      <Img src={url} fill duration={fadeMs} position="50% 40%" style={GRADE} />
    </Animated.View>
  );
}

const sDefinition = styles({
  art: { absolute: true, top: 0, end: 0, bottom: 0, start: 0 },
});
