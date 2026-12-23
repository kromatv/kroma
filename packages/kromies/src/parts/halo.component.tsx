import { use, useEffect, useMemo } from 'react';
import { HaloMaterial } from '../skin/halo.material';
import { BodyContext } from './body.context';

/** The lamp behind it, seen as a glow around its ring. For a dark stage. */
export function Halo() {
  const { color } = use(BodyContext);
  const material = useMemo(() => new HaloMaterial(color), [color]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh position={[0, 0.01, -0.2]} material={material} renderOrder={-2}>
      <planeGeometry args={[1.5, 1.5]} />
    </mesh>
  );
}
