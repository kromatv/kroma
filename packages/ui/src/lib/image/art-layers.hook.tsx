import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import type { ArtLayers, ArtLayersInput } from './art-layers-types';
import { fittedRect, parsePosition } from './cover-rect';
import { NativeView } from '#ui/lib/host/native-host';
import { useImageBackend } from './image-backend.hook';
import { nativeLayers } from './native-layers';
import type { Size } from '../layout/size';

const isCentred = ({ x, y }: ReturnType<typeof parsePosition>) => x === 0.5 && y === 0.5;

const sameSize = (held: Size | null, { width, height }: Size) =>
  held?.width === width && held.height === height;

function useFadeStart(src: string | null, opacity: Animated.Value) {
  const drawn = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (drawn.current === src) {
      return;
    }
    drawn.current = src;
    if (src) {
      opacity.setValue(0);
    }
  }, [src, opacity]);
}

function useBox() {
  const [box, setBox] = useState<Size | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((held) => (sameSize(held, { width, height }) ? held : { width, height }));
  };
  return { box, onLayout };
}

/** Draws artwork through the image backend, at its position. */
export function useArtLayers(input: Readonly<ArtLayersInput>): ArtLayers {
  const backend = useImageBackend();
  const { box, onLayout } = useBox();
  const [natural, setNatural] = useState<Size | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const { src, fit } = input;
  const position = parsePosition(input.position);
  const place = isCentred(position) ? undefined : { fit, position };
  const placed = place !== undefined && !backend.places;

  useFadeStart(src, opacity);

  const rect = placed ? fittedRect(box, natural, place) : null;

  return {
    surface: (style: StyleProp<ViewStyle>, children: ReactNode) => (
      <NativeView onLayout={placed ? onLayout : undefined} style={style}>
        {children}
      </NativeView>
    ),
    layers: nativeLayers({
      ...input,
      backend,
      rect,
      focal: place?.position,
      opacity,
      setNatural: placed ? setNatural : undefined,
    }),
  };
}
