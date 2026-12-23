import { type ReactNode, useEffect, useMemo } from 'react';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface BlockProps {
  /** Metres. */
  wide: number;
  tall: number;
  deep: number;
  round: number;
  at?: readonly [x: number, y: number, z: number];
  /** What it is made of. */
  children: ReactNode;
}

const MIDDLE = [0, 0, 0] as const;

/** A box with round edges, around its own middle. */
export function Block({ wide, tall, deep, round, at = MIDDLE, children }: Readonly<BlockProps>) {
  const shape = useMemo(
    () => new RoundedBoxGeometry(wide, tall, deep, 5, round),
    [wide, tall, deep, round],
  );
  useEffect(() => () => shape.dispose(), [shape]);
  return (
    <mesh geometry={shape} position={at}>
      {children}
    </mesh>
  );
}
