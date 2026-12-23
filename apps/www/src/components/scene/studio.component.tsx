import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { studio } from '#site/lib/scene/studio';

export function Studio() {
  const renderer = useThree(({ gl }) => gl);
  const reflected = useMemo(() => studio(renderer), [renderer]);
  useEffect(() => () => reflected.dispose(), [reflected]);
  return <primitive attach="environment" object={reflected} />;
}
