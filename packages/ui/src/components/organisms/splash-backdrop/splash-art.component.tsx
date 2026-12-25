import { Animated } from 'react-native';
import { Img } from '#ui/components/atoms/img';
import { styles } from '#ui/core';
import { GRADE, useDrift } from '#ui/lib/motion/splash-motion.hook';
import type { Size } from '#ui/lib/layout/size';
import { COVER_POSITION, COVER_ZOOM, driftStart } from '#ui/lib/brand/splash-look';

interface SplashArtProps {
  url: string;
  box: Size;
  /** How long the cover is on screen, both dissolves included. */
  ms: number;
  fadeMs: number;
}

/** The artwork of one cover, drifting slowly under the grade. */
export function SplashArt({ url, box, ms, fadeMs }: Readonly<SplashArtProps>) {
  const drift = useDrift({ ...driftStart(box, ms), zoom: COVER_ZOOM, ms, ...box });
  return (
    <Animated.View style={[s.art, drift]}>
      <Img src={url} fill duration={fadeMs} position={COVER_POSITION} style={GRADE} />
    </Animated.View>
  );
}

const s = styles({
  art: { absolute: true, top: 0, end: 0, bottom: 0, start: 0 },
});
