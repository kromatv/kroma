import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color } from 'three';
import { Device } from '#site/components/devices/device.component';
import { ScreenGlow } from '#site/components/devices/screen-glow.component';
import { ScreenLight } from '#site/components/devices/screen-light.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import { usePicture } from '#site/components/scene/use-picture.hook';
import { LAPTOP, LEANS } from '#site/lib/devices/plan';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import { screenshot } from '#site/lib/pictures';

const STAND = { at: [0, 0.37, 0], turn: 0, lean: LEANS.laptop } as const;

export interface LaptopProps {
  /** Which of the pictures of KROMA on a laptop is on. */
  shows: string;
  /** The mean colour of this picture, which it throws on the keys. */
  light: string;
}

/** An open laptop. */
export function Laptop({ shows, light }: Readonly<LaptopProps>) {
  const shot = usePicture(screenshot('laptop', shows));
  const picture = useMemo(() => new ScreenPicture(LAPTOP), []);
  const glow = useMemo(() => {
    const color = new Color(light);
    return () => color;
  }, [light]);
  useEffect(() => () => picture.dispose(), [picture]);
  useFrame((_, seconds) => picture.show(shot, seconds), -1);
  return (
    <Standing stand={STAND}>
      <Device of="laptop" />
      <Screen outline={LAPTOP} picture={picture} />
      <ScreenLight outline={LAPTOP} light={glow} strength={2} />
      <ScreenGlow outline={LAPTOP} light={glow} strength={0.7} />
    </Standing>
  );
}
