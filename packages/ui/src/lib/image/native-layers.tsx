import { Fragment, type ReactNode } from 'react';
import { Animated, type ImageStyle, View } from 'react-native';
import { absoluteFill } from '#ui/core/tokens';
import type { ArtLayersInput } from '#ui/lib/image/art-layers-types';
import type { ImageBackend, ImageBackendProps } from '#ui/lib/image/image-backend.hook';
import { isImageReady, markImageReady } from '#ui/lib/image/image-ready';
import type { Size } from '#ui/lib/layout/size';

type Input = Pick<
  ArtLayersInput,
  | 'src'
  | 'under'
  | 'alt'
  | 'fit'
  | 'duration'
  | 'errored'
  | 'markLoaded'
  | 'onCovered'
  | 'onLoad'
  | 'onError'
>;

interface NativeLayersArgs extends Input {
  backend: ImageBackend;
  rect: { top: number; left: number; width: number; height: number } | null;
  focal: ImageBackendProps['focal'];
  opacity: Animated.Value;
  setNatural: ((size: Size) => void) | undefined;
}

interface Placement {
  layer: ImageStyle;
  fit: ImageBackendProps['fit'];
}

function placementOf({ rect, fit }: Readonly<NativeLayersArgs>): Placement {
  return rect
    ? { layer: { position: 'absolute', ...rect }, fit: 'stretch' }
    : { layer: absoluteFill, fit };
}

// A backend that fades itself (expo-image) is left alone; one that doesn't
// (React Native's <Image>) is cross-faded here instead.
function fadeOver(at: Readonly<NativeLayersArgs>, uri: string, duration: number): void {
  const covered = () => at.onCovered?.(uri);
  if (!at.backend.fades) {
    Animated.timing(at.opacity, { toValue: 1, duration, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished) {
          covered();
        }
      },
    );
  } else if (at.onCovered) {
    setTimeout(covered, duration);
  }
}

function artLayer(at: Readonly<NativeLayersArgs>, uri: string, { layer, fit }: Placement) {
  const fadeMs = isImageReady(uri) ? 0 : at.duration;
  return at.backend.render({
    uri,
    fit,
    focal: at.focal,
    fadeMs,
    accessibilityLabel: at.alt || undefined,
    onLoad: (size: Size | null) => {
      if (size) {
        at.setNatural?.(size);
      }
      markImageReady(uri);
      at.markLoaded();
      fadeOver(at, uri, fadeMs);
      at.onLoad?.();
    },
    onError: at.onError,
    // ALWAYS the driven value, never a bare number: swapping between
    // `{ opacity: 0 }` and `{ opacity: <value> }` changes the style's shape,
    // and under Fabric a native-driven animation on a prop JS just rewrote
    // does not run at all.
    style: [layer, at.backend.fades ? null : { opacity: at.opacity }],
  });
}

function nativeLayers(at: Readonly<NativeLayersArgs>): ReactNode {
  const placement = placementOf(at);
  const { backend, src, under, focal } = at;
  return (
    <>
      {under && under !== src ? (
        <View key="under" style={placement.layer}>
          {backend.render({
            uri: under,
            fit: placement.fit,
            focal,
            fadeMs: 0,
            style: absoluteFill,
          })}
        </View>
      ) : null}
      {src && !at.errored ? <Fragment key={src}>{artLayer(at, src, placement)}</Fragment> : null}
    </>
  );
}

export { nativeLayers };
