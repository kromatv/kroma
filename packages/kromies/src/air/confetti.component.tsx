import { createPortal, useFrame } from '@react-three/fiber';
import { use, useLayoutEffect, useRef } from 'react';
import { Color, DoubleSide, type InstancedMesh, Object3D } from 'three';
import { BodyContext } from '../parts/body.context';
import { CONFETTI, confetti } from './paths';

const LONGEST_FRAME = 0.1;
const PAPER = [0.03, 0.018] as const;
const COLORS = ['#ffffff', '#ffd24a', '#ff6b8a', '#7ce0b5', '#7cc4ff', '#b79bff'].map(
  (color) => new Color(color),
);
const WHITE = new Color();
const PASSING = { floats: true };

const one = new Object3D();

function fall(paper: InstancedMesh, seconds: number): void {
  confetti(seconds).forEach(({ at, size, turn = [0, 0, 0] }, index) => {
    one.position.set(...at);
    one.rotation.set(...turn);
    one.scale.setScalar(size);
    one.updateMatrix();
    paper.setMatrixAt(index, one.matrix);
  });
  paper.instanceMatrix.needsUpdate = true;
}

function paint(paper: InstancedMesh): void {
  for (let index = 0; index < CONFETTI; index += 1) {
    paper.setColorAt(index, COLORS[index % COLORS.length] ?? WHITE);
  }
}

/** Paper of every colour, falling. */
export function Confetti() {
  const { ground } = use(BodyContext);
  const paper = useRef<InstancedMesh>(null);
  const seconds = useRef(0);

  useLayoutEffect(() => {
    if (paper.current) {
      paint(paper.current);
    }
  }, []);
  useFrame((_, elapsed) => {
    seconds.current += Math.min(elapsed, LONGEST_FRAME);
    if (paper.current) {
      fall(paper.current, seconds.current);
    }
  });

  return createPortal(
    <instancedMesh
      ref={paper}
      args={[undefined, undefined, CONFETTI]}
      frustumCulled={false}
      userData={PASSING}
    >
      <planeGeometry args={PAPER} />
      <meshStandardMaterial roughness={0.5} side={DoubleSide} />
    </instancedMesh>,
    ground,
  );
}
