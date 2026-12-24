import { createPortal, useFrame } from '@react-three/fiber';
import { type ReactNode, use, useRef } from 'react';
import type { Group } from 'three';
import { BodyContext } from '../parts/body.context';
import type { Path } from './paths';

const LONGEST_FRAME = 0.1;

/** The stage does not step back for what floats by. */
const PASSING = { floats: true };

interface FloatsProps {
  count: number;
  path: Path;
  /** One of them, round its own middle. */
  children: ReactNode;
}

/** As many of the same thing in the air around a Kromie, which does not carry them. */
export function Floats({ count, path, children }: Readonly<FloatsProps>) {
  const { ground } = use(BodyContext);
  const all = useRef<Group>(null);
  const seconds = useRef(0);

  useFrame((_, elapsed) => {
    seconds.current += Math.min(elapsed, LONGEST_FRAME);
    path(seconds.current).forEach(({ at, size }, index) => {
      const one = all.current?.children[index];
      one?.position.set(...at);
      one?.scale.setScalar(size);
    });
  });

  return createPortal(
    <group ref={all} userData={PASSING}>
      {Array.from({ length: count }, (_, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the place of a thing is what it is
        <group key={index}>{children}</group>
      ))}
    </group>,
    ground,
  );
}
