import { styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FadeImage } from './fade-image.component';
import { GroundRamp } from './ground-ramp.component';

const TOP_SHADE = 88;
const TOP_ALPHA = 0.6;

export interface ArtBackdropProps {
  art: string | null;
  seed: string;
  stretch?: { scrollY: SharedValue<number>; height: number };
  children?: ReactNode;
}

/** Artwork filling its parent from under the status bar, its top shaded so the
 *  clock and a back button read on any picture. Given `stretch`, it grows
 *  elastically as the page is pulled down past its top. `children` lie on the
 *  artwork, under the shade. */
export function ArtBackdrop({ art, seed, stretch, children }: Readonly<ArtBackdropProps>) {
  const insets = useSafeAreaInsets();
  const pull = useAnimatedStyle(() => {
    const y = Math.min(stretch?.scrollY.value ?? 0, 0);
    return { transform: [{ translateY: y / 2 }, { scale: 1 - y / (stretch?.height ?? 1) }] };
  });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pull]}>
      <FadeImage uri={art} seed={seed} style={StyleSheet.absoluteFill} />
      {children}
      <GroundRamp from={TOP_ALPHA} to={0} style={[s.top, { height: insets.top + TOP_SHADE }]} />
    </Animated.View>
  );
}

const s = styles({ top: { absolute: true, top: 0, start: 0, end: 0 } });
