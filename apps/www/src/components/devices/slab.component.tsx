import { useEffect, useMemo } from 'react';
import type { Outline } from '#site/lib/devices/outline';
import { slabOf } from '#site/lib/devices/slab';

export interface SlabProps {
  /** What it frames. */
  outline: Outline;
  /** Metres of black glass around it. */
  border: number;
  /** Metres. */
  thick: number;
}

function wider({ wide, tall, round }: Outline, by: number): Outline {
  return { wide: wide + 2 * by, tall: tall + 2 * by, round: round + by };
}

function useShapes({ outline, border, thick }: Readonly<SlabProps>) {
  const shapes = useMemo(
    () =>
      [
        slabOf(wider(outline, border), thick),
        slabOf(wider(outline, border - 0.004), 0.002),
      ] as const,
    [outline, border, thick],
  );
  useEffect(() => () => shapes.forEach((shape) => shape.dispose()), [shapes]);
  return shapes;
}

/** Metal behind, black glass in front, with the front of the glass at 0. */
export function Slab(props: Readonly<SlabProps>) {
  const [body, glass] = useShapes(props);
  return (
    <>
      <mesh geometry={body} position-z={-props.thick - 0.001}>
        <meshStandardMaterial
          color="#8d8b8a"
          roughness={0.34}
          metalness={1}
          envMapIntensity={2.4}
        />
      </mesh>
      <mesh geometry={glass} position-z={-0.002}>
        <meshStandardMaterial color="#020203" roughness={0.2} />
      </mesh>
    </>
  );
}
