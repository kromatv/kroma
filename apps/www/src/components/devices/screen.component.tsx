import { useEffect, useMemo } from 'react';
import type { ShaderMaterial } from 'three';
import { GlassMaterial } from '#site/lib/devices/glass.material';
import type { Outline } from '#site/lib/devices/outline';

export interface ScreenProps {
  outline: Outline;
  picture: ShaderMaterial;
}

/** What a device shows, under a glass that reflects the lamps. */
export function Screen({ outline: { wide, tall }, picture }: Readonly<ScreenProps>) {
  const glass = useMemo(() => new GlassMaterial(), []);
  useEffect(() => () => glass.dispose(), [glass]);
  return (
    <>
      <mesh material={picture} position-z={0.001}>
        <planeGeometry args={[wide, tall]} />
      </mesh>
      <mesh material={glass} position-z={0.0025} renderOrder={2}>
        <planeGeometry args={[wide, tall]} />
      </mesh>
    </>
  );
}
