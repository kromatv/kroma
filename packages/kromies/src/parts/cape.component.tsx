import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide } from 'three';
import { CapeGeometry } from '../rig/cape';
import { FROM_HEAD } from './model.component';

const LONGEST_FRAME = 0.1;

/** The red one of a hero, in the wind. */
export function Cape() {
  const cloth = useMemo(() => new CapeGeometry(), []);
  const seconds = useRef(0);
  useEffect(() => () => cloth.dispose(), [cloth]);
  useFrame((_, elapsed) => {
    seconds.current += Math.min(elapsed, LONGEST_FRAME);
    cloth.blow(seconds.current);
  });
  return (
    <mesh name="cape" geometry={cloth} position={FROM_HEAD}>
      <meshStandardMaterial color="#e6283f" roughness={0.45} side={DoubleSide} />
    </mesh>
  );
}
