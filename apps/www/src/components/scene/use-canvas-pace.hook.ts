import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { createPace } from '#site/lib/beams/pace';

const SHARPEST = 2;
const LEAST = 0.75;

/** Draws less sharply while the device is too slow for the scene. */
export function useCanvasPace(): void {
  const setDpr = useThree((state) => state.setDpr);
  const pace = useRef<ReturnType<typeof createPace> | null>(null);
  const drawn = useRef(1);
  useFrame((_, seconds) => {
    pace.current ??= createPace(1);
    const scale = pace.current(1000 * seconds);
    if (scale !== drawn.current) {
      drawn.current = scale;
      setDpr(Math.max(LEAST, Math.min(SHARPEST, devicePixelRatio) * scale));
    }
  });
}
