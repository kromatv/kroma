import { useEffect, useMemo } from 'react';
import { PlaneGeometry } from 'three';
import { poolMaterial, shaftMaterial } from '#site/lib/scene/stage-light';
import { HANGS, SHAFTS } from '#site/lib/scene/shafts';

const LONG = 4.2;
const WIDE = 1.7;

const SHAFT = new PlaneGeometry(WIDE, LONG, 12, 24).translate(0, -LONG / 2, 0);
const FLOOR = new PlaneGeometry(6.4, 3).rotateX(-Math.PI / 2);

const LAMPS = SHAFTS.map((shaft, index) => ({
  ...shaft,
  material: shaftMaterial(shaft.color, index),
}));

/** Six lamps in the colours of the ring, high up behind the stage, that shine down on it and
 *  leave a pool of light each on the ground, `below` metres under the stage. */
export function Shafts({ below }: Readonly<{ below: number }>) {
  const pools = useMemo(() => poolMaterial(SHAFTS, -below), [below]);
  useEffect(() => () => pools.dispose(), [pools]);
  return (
    <>
      <group position={[0, HANGS.high, HANGS.back]}>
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
      <mesh
        geometry={FLOOR}
        material={pools}
        position={[0, -below, HANGS.back]}
        renderOrder={-2}
        dispose={null}
      />
    </>
  );
}
