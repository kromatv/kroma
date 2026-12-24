import { type ReactNode, useLayoutEffect, useState } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import type { ArtLayers, ArtLayersInput } from './art-layers-types';
import { coverRect, parsePosition } from './cover-rect';
import { useImageBackend } from './image-backend.hook';
import { nativeLayers } from './native-layers';
import type { Size } from '../layout/size';

const isCentred = ({ x, y }: ReturnType<typeof parsePosition>) => x === 0.5 && y === 0.5;

const sameSize = (held: Size | null, { width, height }: Size) =>
  held?.width === width && held.height === height;

/** Draws artwork through the image backend, placing a cover by its focal point. */
export function useArtLayers(input: Readonly<ArtLayersInput>): ArtLayers {
  const backend = useImageBackend();
  const [box, setBox] = useState<Size | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const { src, fit } = input;
  const focal = parsePosition(input.position);
  const placed = fit === 'cover' && !isCentred(focal);

  useLayoutEffect(() => {
    if (src) {
      opacity.setValue(0);
    }
  }, [src, opacity]);

  const rect = placed ? coverRect(box, natural, focal) : null;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((held) => (sameSize(held, { width, height }) ? held : { width, height }));
  };

  return {
    surface: (style: StyleProp<ViewStyle>, children: ReactNode) => (
      <View onLayout={placed ? onLayout : undefined} style={style}>
        {children}
      </View>
    ),
    layers: nativeLayers({
      ...input,
      backend,
      rect,
      opacity,
      setNatural: placed ? setNatural : undefined,
    }),
  };
}
