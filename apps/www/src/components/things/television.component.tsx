import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { Color, ShaderMaterial, Vector4 } from 'three';
import { Device } from '#site/components/devices/device.component';
import { Screen } from '#site/components/devices/screen.component';
import { FilmLight } from '#site/components/things/film-light.component';
import { TV, TV_HIGH } from '#site/lib/devices/plan';
import { FLOOR, TelevisionLight } from '#site/lib/devices/television-light';

export interface TelevisionProps {
  picture: ShaderMaterial;
  /** The mean colour of its film. Asked at every frame. */
  light: () => Color;
  /** What keeps its light from the floor: balls, from the middle of its screen. One list for the
   *  whole life of the scene. */
  before?: readonly Vector4[];
}

const NOTHING: readonly Vector4[] = [];

/** A television on its stand, whose film lights the wall behind it, the floor and those who watch
 *  it. */
export function Television({ picture, light, before = NOTHING }: Readonly<TelevisionProps>) {
  const shine = useMemo(() => new TelevisionLight(picture, before), [picture, before]);
  useEffect(() => () => shine.dispose(), [shine]);
  useFrame(({ gl }) => shine.draw(gl), -1);
  return (
    <group position-y={TV_HIGH}>
      <mesh material={shine.air} position-z={-0.12} renderOrder={-2}>
        <planeGeometry args={[7, 4.6]} />
      </mesh>
      <mesh material={shine.spill} geometry={FLOOR} renderOrder={-1} dispose={null} />
      <Device of="television" />
      <Screen outline={TV} picture={picture} />
      <mesh material={shine.haze} position-z={0.012} renderOrder={3}>
        <planeGeometry args={[4.6, 3.4]} />
      </mesh>
      <FilmLight light={light} />
    </group>
  );
}
