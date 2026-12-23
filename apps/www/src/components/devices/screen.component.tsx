import { AdditiveBlending, type ShaderMaterial } from 'three';
import type { Outline } from '#site/lib/devices/outline';

export interface ScreenProps {
  outline: Outline;
  picture: ShaderMaterial;
}

/** What a device shows, under a glass that reflects the lamps. */
export function Screen({ outline: { wide, tall }, picture }: Readonly<ScreenProps>) {
  return (
    <>
      <mesh material={picture} position-z={0.001}>
        <planeGeometry args={[wide, tall]} />
      </mesh>
      <mesh position-z={0.0025} renderOrder={2}>
        <planeGeometry args={[wide, tall]} />
        <meshStandardMaterial
          color="#000000"
          roughness={0.14}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
          envMapIntensity={0.7}
        />
      </mesh>
    </>
  );
}
