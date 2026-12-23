import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { TIME } from '#site/lib/scene/time';
import { bladeOfTheRing } from '#site/lib/merge/blade';

/** Radians a second. */
export const TURNS = -0.12;

/** The O of KROMA in six pieces of glass, with a light in each. It turns, and so does its light on
 *  the wall. */
export function Ring() {
  const ring = useRef<Group>(null);
  const blades = useMemo(() => WHEEL_COLORS.map((_, blade) => bladeOfTheRing(blade)), []);
  useEffect(() => () => blades.forEach((blade) => blade.dispose()), [blades]);
  useFrame(() => {
    if (ring.current) {
      ring.current.rotation.z = TURNS * TIME.value;
    }
  });
  return (
    <group ref={ring}>
      {WHEEL_COLORS.map((color, blade) => (
        <mesh key={color} geometry={blades[blade]}>
          <meshPhysicalMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.58}
            roughness={0.42}
            clearcoat={1}
            clearcoatRoughness={0.05}
          />
        </mesh>
      ))}
    </group>
  );
}
