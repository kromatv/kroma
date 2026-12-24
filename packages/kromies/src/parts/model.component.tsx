import { useLoader } from '@react-three/fiber';
import { Suspense, use, useMemo } from 'react';
import { MathUtils } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { finished } from '../skin/fabric';
import { LookContext } from '../skin/look.context';
import { ArrivedContext } from '../stage/arrived.context';
import { useRefit } from '../stage/refit.context';
import { unpacked } from '../stage/unpacked';

/** The accessories are modelled on the resting body, and the head carries them. */
export const FROM_HEAD = [0, -0.326, 0.01] as const;

const ORIGIN = [0, 0, 0] as const;

const radians = MathUtils.degToRad;

export interface ModelProps {
  src: string;
  /** Where its own middle goes, when it was modelled round the origin. */
  at?: readonly [number, number, number];
  /** Degrees round its own middle: towards the reader, round to its left, and leaning to its left. */
  turn?: readonly [number, number, number];
  /** What carries it. Defaults to the head, which moves. */
  on?: 'head' | 'hand' | 'ground';
}

function Loaded({ src, at = ORIGIN, turn = ORIGIN, on = 'head' }: Readonly<ModelProps>) {
  const { scene } = useLoader(GLTFLoader, src, unpacked);
  const look = use(LookContext);
  const model = useMemo(() => finished(scene.clone(), look), [scene, look]);
  const [x, y, z] = on === 'head' ? FROM_HEAD : ORIGIN;
  const [forward, round, over] = turn;
  useRefit();
  return (
    <primitive
      object={model}
      position={[x + at[0], y + at[1], z + at[2]]}
      rotation={[radians(forward), radians(round), radians(-over), 'YZX']}
    />
  );
}

/** A model that the head carries. A body that is there already does not wait for it. */
export function Model(props: Readonly<ModelProps>) {
  const arrived = use(ArrivedContext);
  return (
    <Suspense fallback={arrived ? null : <Loaded {...props} />}>
      <Loaded {...props} />
    </Suspense>
  );
}
