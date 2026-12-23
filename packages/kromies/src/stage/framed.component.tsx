import { useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, useCallback, useRef } from 'react';
import type { Box3, Group } from 'three';
import { viewOf } from './framing';
import { measure } from './measure';
import { RefitContext } from './refit.context';

/** Keeps everything on the stage in the picture, whatever its shape and whatever they hold. */
export function Framed({ children }: Readonly<{ children: ReactNode }>) {
  const cast = useRef<Group>(null);
  const seen = useRef<Box3 | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const refit = useCallback(() => {
    seen.current = null;
    invalidate();
  }, [invalidate]);

  useFrame(({ camera, size }) => {
    if (cast.current && !seen.current) {
      seen.current = measure(cast.current);
    }
    if (seen.current && !seen.current.isEmpty()) {
      const { from, at } = viewOf(seen.current, size.width / size.height);
      camera.position.copy(from);
      camera.lookAt(at);
    }
  });

  return (
    <RefitContext value={refit}>
      <group ref={cast}>{children}</group>
    </RefitContext>
  );
}
