import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import { Color, type MeshStandardMaterial, type PointLight } from 'three';
import { LightOfOne } from '#site/lib/scene/light-of-one';

export interface FloorLampProps {
  color: string;
  /** Metres, to the middle of its globe. */
  tall: number;
  /** How bright it is, from 0 to 1. */
  light: Readonly<RefObject<number>>;
}

/** The globe of milky glass, and the light it gives. */
function Globe({ color, light }: Readonly<Omit<FloorLampProps, 'tall'>>) {
  const globe = useRef<MeshStandardMaterial>(null);
  const lamp = useRef<PointLight>(null);
  const air = useMemo(() => new LightOfOne(color), [color]);
  const lit = useMemo(() => new Color(color).lerp(new Color('#ffffff'), 0.45), [color]);
  useEffect(() => () => air.dispose(), [air]);
  useFrame(() => {
    air.shine(0.7 * light.current);
    if (globe.current && lamp.current) {
      globe.current.emissiveIntensity = Math.min(1, 0.04 + 1.2 * light.current);
      lamp.current.intensity = 5 * light.current;
    }
  });
  return (
    <>
      <mesh>
        <sphereGeometry args={[0.135, 40, 28]} />
        <meshStandardMaterial ref={globe} color="#6d655d" emissive={lit} roughness={0.22} />
      </mesh>
      <mesh material={air} position-z={-0.14} renderOrder={-2}>
        <planeGeometry args={[4, 4]} />
      </mesh>
      <pointLight ref={lamp} color={color} distance={6} decay={1.6} />
    </>
  );
}

/** A globe of light on a thin stem. */
export function FloorLamp({ tall, ...globe }: Readonly<FloorLampProps>) {
  return (
    <>
      <mesh position-y={0.011}>
        <cylinderGeometry args={[0.15, 0.155, 0.022, 48]} />
        <meshStandardMaterial color="#2a2a2e" roughness={0.35} metalness={0.9} />
      </mesh>
      <mesh position-y={tall / 2}>
        <cylinderGeometry args={[0.009, 0.009, tall, 12]} />
        <meshStandardMaterial color="#5a5653" roughness={0.3} metalness={1} />
      </mesh>
      <group position-y={tall}>
        <Globe {...globe} />
      </group>
    </>
  );
}
