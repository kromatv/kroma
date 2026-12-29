import { useKitSettings } from '../kit-settings';
// React Native's <Image> by default; an app registers another (expo-image) at its root.

import type { ReactElement } from 'react';
import { Animated, type ImageStyle, type StyleProp } from 'react-native';

export interface ImageBackendProps {
  uri: string;
  fit: 'cover' | 'contain' | 'stretch';
  style: StyleProp<ImageStyle>;
  fadeMs: number;
  /** Where the picture stands in its box, as shares of what is left: `{ x: 0.5, y: 0.28 }`. For a
   *  `cover`, the point to keep in view. Left out for the centre. */
  focal?: { x: number; y: number };
  accessibilityLabel?: string;
  onLoad?: (size: { width: number; height: number } | null) => void;
  onError?: () => void;
}

export interface ImageBackend {
  /** True when the backend animates its own load-in; <Img> then leaves opacity
   *  alone instead of cross-fading a component it does not control. */
  fades: boolean;
  /** True when the backend keeps `focal` in view by itself; <Img> then measures
   *  nothing, instead of laying out a picture whose size it had to wait for. */
  places?: boolean;
  render: (props: ImageBackendProps) => ReactElement;
  /** Warms this backend's own cache with `uri`; resolves true once it is cached. */
  prefetch?: (uri: string) => Promise<boolean>;
}

// `Animated.Image`: on the New Architecture a plain one logs "Error while converting prop
// 'opacity'" on every frame of the fade.
const reactNativeImage: ImageBackend = {
  fades: false,
  render: ({ uri, fit, style, accessibilityLabel, onLoad, onError }) => (
    <Animated.Image
      source={{ uri }}
      resizeMode={fit}
      style={style}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      onLoad={(e) => onLoad?.(e.nativeEvent.source)}
      onError={onError}
    />
  ),
};

/** The decoder configured by this image's app root. */
export function useImageBackend(): ImageBackend {
  return useKitSettings().image ?? reactNativeImage;
}

export { reactNativeImage };
