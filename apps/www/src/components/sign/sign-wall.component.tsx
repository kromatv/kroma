import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { TextureLoader } from 'three';
import { picture } from '#site/lib/pictures';
import { signWall } from '#site/lib/wall/sign-wall';

const BEHIND = -0.2;

export function SignWall() {
  const glow = useLoader(TextureLoader, picture('sign-glow'));
  const material = useMemo(() => signWall(glow), [glow]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material} position-z={BEHIND}>
      <planeGeometry args={[16, 14]} />
    </mesh>
  );
}
