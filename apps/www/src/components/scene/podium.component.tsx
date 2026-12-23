import { useMemo } from 'react';
import { podiumOf } from '#site/lib/scene/podium';
import { PolishedMaterial } from '#site/lib/scene/polished.material';
import { glowMaterial, rimMaterial } from '#site/lib/scene/stage-light';

export interface PodiumProps {
  /** Metres. */
  radius: number;
  tall: number;
  /** Of the light at its foot, and of the Kromie that is seen again in its top. */
  color: string;
}

/** A round black step, polished, for one Kromie. Its top is at the ground of its group. */
export function Podium({ radius, tall, color }: Readonly<PodiumProps>) {
  const { body, rim, glow } = useMemo(() => podiumOf(radius, tall), [radius, tall]);
  const materials = useMemo(
    () => ({
      body: new PolishedMaterial(color),
      rim: rimMaterial(color),
      glow: glowMaterial(color, radius),
    }),
    [color, radius],
  );
  return (
    <group>
      <mesh geometry={body} material={materials.body} />
      <mesh geometry={rim} material={materials.rim} position-y={-tall} />
      <mesh geometry={glow} material={materials.glow} position-y={0.002 - tall} renderOrder={-1} />
    </group>
  );
}
