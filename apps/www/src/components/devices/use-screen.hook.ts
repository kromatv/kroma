import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useSlides } from '#site/components/scene/use-picture.hook';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import type { Outline } from '#site/lib/devices/outline';
import { screenshot } from '#site/lib/pictures';
import { ofEachScene } from '#site/lib/reel';

type Device = Parameters<typeof screenshot>[0];

const shotsOf = (device: Device) => ofEachScene(({ id }) => screenshot(device, id));

const SHOTS = {
  laptop: shotsOf('laptop'),
  tablet: shotsOf('tablet'),
  phone: shotsOf('phone'),
  handheld: [screenshot('handheld', 'sintel')],
} as const satisfies Record<Device, readonly [string, ...string[]]>;

/** What a device shows: KROMA, with the film of the reel that is on. A handheld always shows the
 *  same one. */
export function useScreen(device: Device, outline: Outline, on: number): ScreenPicture {
  const shot = useSlides(SHOTS[device], on);
  const screen = useMemo(() => new ScreenPicture(outline), [outline]);
  useEffect(() => () => screen.dispose(), [screen]);
  useFrame((_, seconds) => screen.show(shot(), seconds), -1);
  return screen;
}
