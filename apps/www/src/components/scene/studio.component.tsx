import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { studio } from '#site/lib/scene/studio';

export function Studio() {
  const renderer = useThree(({ gl }) => gl);
  const room = useMemo(() => studio(renderer), [renderer]);
  useEffect(() => () => room.dispose(), [room]);
  return <primitive attach="environment" object={room.texture} />;
}
