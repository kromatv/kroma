import { headShade } from '@kromatv/app';
import { useTheme, Veil } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FadeImage } from './fade-image.component';

const BAR = 44;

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
  const { top } = useSafeAreaInsets();
  const theme = useTheme();
  const pull = useAnimatedStyle(() => {
    const y = Math.min(stretch?.scrollY.value ?? 0, 0);
    return { transform: [{ translateY: y / 2 }, { scale: 1 - y / (stretch?.height ?? 1) }] };
  });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pull]}>
      <FadeImage uri={art} seed={seed} style={StyleSheet.absoluteFill} />
      {children}
      <Veil ramp={headShade(top + BAR)(theme)} />
    </Animated.View>
  );
}
