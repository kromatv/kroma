import { useEffect, useMemo } from 'react';
import { lettersOfTheLogo } from '#site/lib/scene/letters';

/** How much each letter turns to the middle, in radians for each metre it is away from it. */
const TURN = 0.13;
const AHEAD = 0.07;

/** The K, the R, the M and the A of KROMA, standing around the place of the O. */
export function Letters() {
  const letters = useMemo(() => lettersOfTheLogo(), []);
  useEffect(() => () => letters.forEach(({ geometry }) => geometry.dispose()), [letters]);
  return letters.map(({ geometry, across }) => (
    <mesh
      key={across}
      geometry={geometry}
      position-x={across}
      position-z={AHEAD * across ** 2}
      rotation-y={-TURN * across}
    >
      <meshPhysicalMaterial
        color="#a39d93"
        roughness={0.38}
        clearcoat={1}
        clearcoatRoughness={0.12}
      />
    </mesh>
  ));
}
