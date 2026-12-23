import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { whenCompiled } from '#site/lib/scene/when-compiled';

/** Frames drawn before the scene is shown: the first ones hand its shapes to the graphics card. */
const REHEARSALS = 3;

export interface OpeningProps {
  /** Told once the scene can be drawn. */
  onReady: () => void;
  /** Told once it has been drawn well enough to be shown. */
  onOpen: () => void;
}

/** Comes after all that has to be there before a scene is shown. */
export function Opening({ onReady, onOpen }: Readonly<OpeningProps>) {
  const drawn = useRef(0);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  useEffect(() => whenCompiled({ gl, scene, camera }, onReady), [gl, scene, camera, onReady]);
  useFrame(() => {
    drawn.current += 1;
    if (drawn.current === REHEARSALS) {
      onOpen();
    }
  });
  return null;
}
