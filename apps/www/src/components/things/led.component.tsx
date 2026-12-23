import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, type MeshBasicMaterial } from 'three';
import { TIME } from '#site/lib/scene/time';

export interface LedProps {
  color: string;
  at: readonly [x: number, y: number, z: number];
  /** How often it blinks. Left out, it stays lit. */
  pace?: number;
}

/** A small light on the front of a machine. */
export function Led({ color, at, pace = 0 }: Readonly<LedProps>) {
  const lamp = useRef<MeshBasicMaterial>(null);
  const lit = useMemo(() => new Color(color), [color]);
  useFrame(() => {
    const blink = pace && Math.sin(pace * TIME.value) + Math.sin(2.7 * pace * TIME.value) > 0.9;
    lamp.current?.color.copy(lit).multiplyScalar(blink ? 0.2 : 1.6);
  });
  return (
    <mesh position={at}>
      <sphereGeometry args={[0.0085, 16, 12]} />
      <meshBasicMaterial ref={lamp} />
    </mesh>
  );
}
