import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { ShaderMaterial } from 'three';
import { Device } from '#site/components/devices/device.component';
import { Screen } from '#site/components/devices/screen.component';
import { filmAir } from '#site/lib/devices/film-air';
import { FilmMirror } from '#site/lib/devices/film-mirror';
import { TV, TV_HIGH } from '#site/lib/devices/plan';

/** A television on its stand, with the air around it in the light of its film. */
export function Television({ picture }: Readonly<{ picture: ShaderMaterial }>) {
  const { mirror, air } = useMemo(() => {
    const small = new FilmMirror(picture);
    return { mirror: small, air: filmAir(small.shown, TV) };
  }, [picture]);
  useEffect(
    () => () => {
      mirror.dispose();
      air.dispose();
    },
    [mirror, air],
  );
  useFrame(({ gl }) => mirror.draw(gl), -1);
  return (
    <group position-y={TV_HIGH}>
      <mesh material={air} position-z={-0.12} renderOrder={-2}>
        <planeGeometry args={[7, 4.6]} />
      </mesh>
      <Device of="television" />
      <Screen outline={TV} picture={picture} />
    </group>
  );
}
