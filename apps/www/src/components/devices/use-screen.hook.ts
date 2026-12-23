import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { TextureLoader } from 'three';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import type { Outline } from '#site/lib/devices/outline';
import { screenshot } from '#site/lib/pictures';
import { SCENES } from '#site/lib/reel';
import { inItsColors } from '#site/lib/scene/in-its-colors';

type Device = Parameters<typeof screenshot>[0];

/** What a device shows: KROMA, with the film of the reel that is on. */
export function useScreen(device: Device, outline: Outline, on: number): ScreenPicture {
  const addresses = SCENES.map(({ id }) => screenshot(device, id));
  const pictures = useLoader(TextureLoader, addresses);
  const screen = useMemo(() => {
    pictures.forEach(inItsColors);
    return new ScreenPicture(outline);
  }, [pictures, outline]);
  useEffect(() => () => screen.dispose(), [screen]);
  useFrame((_, seconds) => screen.show(pictures[on], seconds), -1);
  return screen;
}
