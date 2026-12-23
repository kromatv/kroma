import { useMemo } from 'react';
import { podiumOf } from '#site/lib/scene/podium';
import { glowMaterial, rimMaterial } from '#site/lib/scene/stage-light';

export interface PodiumProps {
  /** Metres. */
  radius: number;
  tall: number;
}

/** A round step with the light of the ring at its foot. Its top is at the ground of its group. */
export function Podium({ radius, tall }: Readonly<PodiumProps>) {
  const { body, rim, glow } = useMemo(() => podiumOf(radius, tall), [radius, tall]);
  const light = useMemo(() => ({ rim: rimMaterial(), glow: glowMaterial(radius) }), [radius]);
  return (
    <group>
      <mesh geometry={body}>
        <meshStandardMaterial color="#0d0d12" roughness={0.36} metalness={0.15} />
      </mesh>
      <mesh geometry={rim} material={light.rim} position-y={-tall} />
      <mesh geometry={glow} material={light.glow} position-y={0.002 - tall} renderOrder={-1} />
    </group>
  );
}
