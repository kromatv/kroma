import { Box, styles, useReducedMotion } from '@kromatv/ui/kit';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { lazy, Suspense } from 'react';
import { StyleSheet } from 'react-native';
import { useQuiet } from '#mobile/lib/quiet.hook';

const STILL: number = require('../../../assets/images/popcorn-kromie.webp');

const lab: any = globalThis;
const LivePopcornKromie = lazy(() => {
  lab.__lab?.('asked', {});
  return import('./live-popcorn-kromie.component').then((mod) => {
    lab.__lab?.('loaded', {});
    return { default: mod.LivePopcornKromie };
  });
});

/** A Kromie that eats popcorn, for a page with nothing else on it. It is a picture until the page
 *  is drawn, and stays one for a reader who asked for less motion. */
export function PopcornKromie() {
  const quiet = useQuiet();
  const still = useReducedMotion();
  const focused = useIsFocused();
  const picture = <Image source={STILL} style={StyleSheet.absoluteFill} />;

  return (
    <Box style={s.box} aria-hidden>
      {quiet && !still ? (
        <Suspense fallback={picture}>
          <LivePopcornKromie picture={picture} paused={!focused} />
        </Suspense>
      ) : (
        picture
      )}
    </Box>
  );
}

const s = styles({ box: { w: 240, h: 240 } });
