import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import { type Group, PlaneGeometry } from 'three';
import { Ring, TURNS } from '#site/components/merge/ring.component';
import { HIGH, lightAt, oneAt } from '#site/lib/merge/merge';
import { LightAround } from '#site/lib/scene/light-around';
import { tileOf } from '#site/lib/scene/tile';
import { TIME } from '#site/lib/scene/time';

const TILE = tileOf(1.3);

const BEHIND = 0.3;
const FLOOR_SHARE = 0.55;

/** The floor from the wall to the reader. The middle of its light is under the icon. */
function floorOf({ wide, deep }: { wide: number; deep: number }): PlaneGeometry {
  const seen = deep / 2 + BEHIND;
  const plane = new PlaneGeometry(wide, seen)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.001, seen / 2 - BEHIND + 0.004);
  plane.attributes.uv?.setY(0, seen / deep);
  plane.attributes.uv?.setY(1, seen / deep);
  return plane;
}

const FLOOR = floorOf({ wide: 6.4, deep: 3.6 });

function Air({ clock }: Readonly<{ clock: RefObject<number> }>) {
  const [wall, floor] = useMemo(
    () => [new LightAround(WHEEL_COLORS), new LightAround(WHEEL_COLORS)] as const,
    [],
  );
  useEffect(
    () => () => {
      wall.dispose();
      floor.dispose();
    },
    [wall, floor],
  );
  useFrame(() => {
    const strength = lightAt(clock.current);
    const turn = (TURNS * TIME.value) / (2 * Math.PI);
    wall.shine(strength, turn);
    floor.shine(FLOOR_SHARE * strength, turn);
  });
  return (
    <>
      <mesh material={wall} position={[0, HIGH, -BEHIND]} renderOrder={-2}>
        <planeGeometry args={[8.4, 8.4]} />
      </mesh>
      <mesh material={floor} geometry={FLOOR} renderOrder={-2} dispose={null} />
    </>
  );
}

/** The icon of KROMA, with its ring in glass and its light around it. */
export function TheOne({ clock }: Readonly<{ clock: RefObject<number> }>) {
  const one = useRef<Group>(null);
  useFrame(() => {
    const size = oneAt(clock.current);
    if (one.current) {
      one.current.visible = size > 0.01;
      one.current.scale.setScalar(Math.max(0.01, size));
    }
  });
  return (
    <>
      <Air clock={clock} />
      <group ref={one} position-y={HIGH}>
        <mesh geometry={TILE} dispose={null}>
          <meshPhysicalMaterial
            color="#0d0d11"
            roughness={0.35}
            clearcoat={1}
            clearcoatRoughness={0.1}
          />
        </mesh>
        <group position-z={0.02} scale={0.87}>
          <Ring />
        </group>
      </group>
    </>
  );
}
