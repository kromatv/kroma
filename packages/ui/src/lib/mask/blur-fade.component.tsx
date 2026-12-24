import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { activeTheme, onPaper, useStyleScope } from '#ui/core';
import { useKitSettings } from '#ui/lib/kit-settings';
import { StableMaskedView } from '#ui/lib/mask/stable-masked-view.component';
import { type EasedStop, easedStops } from './eased';
import { GPU_MASKS } from './gpu-masks';
import { MASK_OPAQUE } from './ramp';

const INTENSITY = 40;

export interface BlurFadeProps {
  /** How far down the blur is whole, in px. */
  whole: number;
  height: number;
}

/** Whether a blur can thin out here: it takes a mask, and the platform's blur. */
export function useBlurFades(): boolean {
  const { frost, frostEnabled } = useKitSettings();
  return GPU_MASKS && frostEnabled && frost !== null;
}

function Ramp({ stops, height }: Readonly<{ stops: readonly EasedStop[]; height: number }>) {
  return (
    <Svg width="100%" height={height}>
      <Defs>
        <LinearGradient id="blur" x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
          {stops.map(({ y, left }) => (
            <Stop key={y} offset={y / height} stopColor={MASK_OPAQUE} stopOpacity={left} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill="url(#blur)" />
    </Svg>
  );
}

/** A blur of what is behind it that thins out to nothing at `height`. */
export function BlurFade({ whole, height }: Readonly<BlurFadeProps>) {
  const theme = activeTheme(useStyleScope().theme);
  const { frost: Blur } = useKitSettings();
  return Blur ? (
    <StableMaskedView
      style={StyleSheet.absoluteFill}
      contentStyle={StyleSheet.absoluteFill}
      maskElement={<Ramp stops={easedStops(whole, height)} height={height} />}
    >
      <Blur
        intensity={INTENSITY}
        tint={onPaper(theme) ? 'light' : 'dark'}
        style={StyleSheet.absoluteFill}
      />
    </StableMaskedView>
  ) : null;
}
