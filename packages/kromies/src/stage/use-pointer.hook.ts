import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import { type Point, seenFrom } from '../move/gaze';

/** Where the pointer is on the page, as the stage sees it. */
export function usePointer(): RefObject<Point> {
  const canvas = useThree((state) => state.gl.domElement);
  const at = useRef<Point>([0, 0]);

  useEffect(() => {
    const follow = ({ clientX, clientY }: PointerEvent) => {
      at.current = seenFrom(canvas.getBoundingClientRect(), [clientX, clientY]);
    };
    window.addEventListener('pointermove', follow, { passive: true });
    return () => window.removeEventListener('pointermove', follow);
  }, [canvas]);

  return at;
}
