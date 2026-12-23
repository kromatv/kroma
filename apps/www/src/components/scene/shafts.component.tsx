import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { PlaneGeometry } from 'three';
import { shaftMaterial } from '#site/lib/scene/stage-light';

const LONG = 4.2;
const WIDE = 1.7;

const SHAFT = new PlaneGeometry(WIDE, LONG, 12, 24).translate(0, -LONG / 2, 0);

const LAMPS = WHEEL_COLORS.map((color, index) => {
  const across = index - (WHEEL_COLORS.length - 1) / 2;
  return {
    color,
    at: 0.42 * across,
    leans: 0.13 * across + 0.05 * Math.sin(index * 2.4),
    material: shaftMaterial(color, index),
  };
});

/** Six lamps in the colours of the ring, high up behind the stage, that shine down on it. */
export function Shafts() {
  return (
    <group position={[0, 2.5, -1.7]}>
      {LAMPS.map(({ color, at, leans, material }) => (
        <mesh
          key={color}
          geometry={SHAFT}
          material={material}
          position-x={at}
          rotation-z={leans}
          renderOrder={-2}
          dispose={null}
        />
      ))}
    </group>
  );
}
