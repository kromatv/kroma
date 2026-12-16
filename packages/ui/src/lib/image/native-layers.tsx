import { Fragment, type ReactNode } from 'react';
import { Animated, View } from 'react-native';
import { absoluteFill } from '#ui/core/tokens';
import type { ImageBackend } from '#ui/lib/image/image-backend.hook';
import { isImageReady, markImageReady } from '#ui/lib/image/image-ready';

interface Size {
  width: number;
  height: number;
}

interface NativeLayersArgs {
  backend: ImageBackend;
  src: string | null;
  under: string | null;
  alt: string;
  fit: 'cover' | 'contain';
  rect: { top: number; left: number; width: number; height: number } | null;
  duration: number;
  errored: boolean;
  opacity: Animated.Value;
  setNatural: ((size: Size) => void) | undefined;
  markLoaded: () => void;
  onCovered: ((uri: string) => void) | undefined;
  onLoad: (() => void) | undefined;
  onError: () => void;
}

function nativeLayers(at: Readonly<NativeLayersArgs>): ReactNode {
  const layer = at.rect ? { position: 'absolute' as const, ...at.rect } : absoluteFill;
  const mode = at.rect ? ('stretch' as const) : at.fit;
  const { backend } = at;
  // A backend that fades itself (expo-image) is left alone; one that doesn't
  // (React Native's <Image>) is cross-faded here instead.
  const leaf = (uri: string, animated: boolean) => {
    const fadeMs = isImageReady(uri) ? 0 : at.duration;
    return backend.render({
      uri,
      fit: mode,
      fadeMs,
      accessibilityLabel: at.alt || undefined,
      onLoad: (size: Size | null) => {
        if (size) {
          at.setNatural?.(size);
        }
        markImageReady(uri);
        at.markLoaded();
        const cover = () => at.onCovered?.(uri);
        if (backend.fades) {
          if (at.onCovered) {
            setTimeout(cover, fadeMs);
          }
        } else {
          Animated.timing(at.opacity, {
            toValue: 1,
            duration: fadeMs,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) {
              cover();
            }
          });
        }
        at.onLoad?.();
      },
      onError: at.onError,
      // ALWAYS the driven value, never a bare number: swapping between
      // `{ opacity: 0 }` and `{ opacity: <value> }` changes the style's shape,
      // and under Fabric a native-driven animation on a prop JS just rewrote
      // does not run at all.
      style: [layer, animated && !backend.fades ? { opacity: at.opacity } : null],
    });
  };

  return (
    <>
      {at.under && at.under !== at.src ? (
        <View key="under" style={layer}>
          {backend.render({ uri: at.under, fit: mode, fadeMs: 0, style: absoluteFill })}
        </View>
      ) : null}
      {at.src && !at.errored ? <Fragment key={at.src}>{leaf(at.src, true)}</Fragment> : null}
    </>
  );
}

export type { Size };
export { nativeLayers };
