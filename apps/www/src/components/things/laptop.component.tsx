import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { TextureLoader } from 'three';
import { Device } from '#site/components/devices/device.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import { LAPTOP, LEANS } from '#site/lib/devices/plan';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import { screenshot } from '#site/lib/pictures';
import { inItsColors } from '#site/lib/scene/in-its-colors';

const STAND = { at: [0, 0.37, 0], turn: 0, lean: LEANS.laptop } as const;

export interface LaptopProps {
  /** Which of the pictures of KROMA on a laptop is on. */
  shows: string;
}

/** An open laptop. */
export function Laptop({ shows }: Readonly<LaptopProps>) {
  const shot = useLoader(TextureLoader, screenshot('laptop', shows));
  const picture = useMemo(() => {
    inItsColors(shot);
    return new ScreenPicture(LAPTOP);
  }, [shot]);
  useEffect(() => () => picture.dispose(), [picture]);
  useFrame((_, seconds) => picture.show(shot, seconds), -1);
  return (
    <Standing stand={STAND}>
      <Device of="laptop" />
      <Screen outline={LAPTOP} picture={picture} />
    </Standing>
  );
}
