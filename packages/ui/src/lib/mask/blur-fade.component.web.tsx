import { StyleSheet, View } from 'react-native';
import { useKitSettings } from '#ui/lib/kit-settings';
import { backdropBlur, maskImage } from '#ui/lib/style/css';
import type { BlurFadeProps } from './blur-fade.component';
import { easedStops } from './eased';

const BLUR = 12;

/** Whether a blur can thin out here: a browser masks one in CSS. */
export function useBlurFades(): boolean {
  const { frostEnabled, frostLayerOnly } = useKitSettings();
  return frostEnabled && !frostLayerOnly;
}

/** A blur of what is behind it that thins out to nothing at `height`. */
export function BlurFade({ whole, height }: Readonly<BlurFadeProps>) {
  const ramp = easedStops(whole, height).map(({ y, left }) => `rgba(0,0,0,${left}) ${y}px`);
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        backdropBlur(BLUR),
        maskImage(`linear-gradient(180deg, ${ramp.join(', ')})`),
      ]}
    />
  );
}
