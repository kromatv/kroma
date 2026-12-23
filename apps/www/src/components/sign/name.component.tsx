import { useEffect, useMemo } from 'react';
import { lettersOfTheLogo } from '#site/lib/sign/letters';

/** The K, the R, the M and the A of KROMA, on the wall around the place of the O. */
export function Name() {
  const letters = useMemo(() => lettersOfTheLogo(), []);
  useEffect(() => () => letters.forEach((letter) => letter.dispose()), [letters]);
  return letters.map((letter) => (
    <mesh key={letter.uuid} geometry={letter}>
      <meshStandardMaterial
        attach="material-0"
        color="#a8a6a2"
        emissive="#f5f3ee"
        emissiveIntensity={0.8}
        roughness={0.6}
      />
      <meshStandardMaterial attach="material-1" color="#8f9098" metalness={1} roughness={0.34} />
    </mesh>
  ));
}
