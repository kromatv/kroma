import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, type PointLight } from 'three';

/** Shares of the way to the new colour, a second. */
const PACE = 3;

const PLACES = [-0.8, 0.8] as const;

/** What the television throws on everything around it. It changes with the film. */
export function FilmLight({ color }: Readonly<{ color: string }>) {
  const lights = useRef<(PointLight | null)[]>([]);
  const next = useRef(new Color());
  useFrame((_, seconds) => {
    next.current.set(color);
    for (const light of lights.current) {
      light?.color.lerp(next.current, 1 - Math.exp(-PACE * seconds));
    }
  });
  return PLACES.map((across, index) => (
    <pointLight
      key={across}
      ref={(light) => {
        lights.current[index] = light;
      }}
      intensity={6}
      decay={1.8}
      position={[across, 1.3, -0.4]}
    />
  ));
}
