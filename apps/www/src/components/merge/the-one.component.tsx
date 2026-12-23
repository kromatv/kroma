import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { Ring, TURNS } from '#site/components/merge/ring.component';
import { HIGH, lightAt, oneAt } from '#site/lib/merge/merge';
import { LightAround } from '#site/lib/scene/light-around';
import { tileOf } from '#site/lib/scene/tile';
import { TIME } from '#site/lib/scene/time';

const TILE = tileOf(1.3);

function Air({ clock }: Readonly<{ clock: RefObject<number> }>) {
  const air = useMemo(() => new LightAround(WHEEL_COLORS), []);
  useEffect(() => () => air.dispose(), [air]);
  useFrame(() => {
    air.shine(lightAt(clock.current), (TURNS * TIME.value) / (2 * Math.PI));
  });
  return (
    <>
      <mesh material={air} position={[0, HIGH, -0.3]} renderOrder={-2}>
        <planeGeometry args={[8.4, 8.4]} />
      </mesh>
      <mesh material={air} position={[0, 0.002, 0.1]} rotation-x={-Math.PI / 2} renderOrder={-2}>
        <planeGeometry args={[5.2, 3]} />
      </mesh>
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
