import { useEffect, useMemo } from 'react';
import { LightOfOne } from '#site/lib/scene/light-of-one';

export interface AirProps {
  color: string;
  at: readonly [x: number, y: number, z: number];
  /** Metres from one side to the other. */
  wide: number;
  /** Defaults to 1. */
  strength?: number;
}

/** Coloured light in the air behind something. */
export function Air({ color, at, wide, strength = 1 }: Readonly<AirProps>) {
  const light = useMemo(() => new LightOfOne(color, strength), [color, strength]);
  useEffect(() => () => light.dispose(), [light]);
  return (
    <mesh material={light} position={at} renderOrder={-2}>
      <planeGeometry args={[wide, wide]} />
    </mesh>
  );
}
