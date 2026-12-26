import { Box, styles, useReducedMotion } from '@kromatv/ui/kit';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { lazy, Suspense } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useQuiet } from '#mobile/lib/quiet.hook';
import { type KromieScene, STILLS } from './scenes';

const TALLEST = 240;
const SHARE_OF_WINDOW = 0.4;

const LiveKromie = lazy(() =>
  import('./live-kromie.component').then((mod) => ({ default: mod.LiveKromie })),
);

/** A Kromie for a page with nothing else on it. It is a picture until the page is drawn, and stays
 *  one for a reader who asked for less motion. */
export function PageKromie({ scene }: Readonly<{ scene: KromieScene }>) {
  const quiet = useQuiet();
  const still = useReducedMotion();
  const focused = useIsFocused();
  const { height } = useWindowDimensions();
  const side = Math.min(TALLEST, height * SHARE_OF_WINDOW);
  const picture = <Image source={STILLS[scene]} style={StyleSheet.absoluteFill} />;

  return (
    <Box style={[s.box, { width: side }]} aria-hidden>
      {quiet && !still ? (
        <Suspense fallback={picture}>
          <LiveKromie scene={scene} picture={picture} paused={!focused} />
        </Suspense>
      ) : (
        picture
      )}
    </Box>
  );
}

const s = styles({ box: { aspectRatio: 1 } });
