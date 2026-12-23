import { useLoader } from '@react-three/fiber';
import { Suspense, useMemo } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useRefit } from '../stage/refit.context';

/** The accessories are modelled on the resting body, and the head carries them. */
const FROM_HEAD = [0, -0.326, 0.01] as const;

const ORIGIN = [0, 0, 0] as const;

export interface ModelProps {
  src: string;
  /** Where its own middle goes, when it was modelled round the origin. */
  at?: readonly [number, number, number];
}

function Loaded({ src, at = ORIGIN }: Readonly<ModelProps>) {
  const { scene } = useLoader(GLTFLoader, src);
  const model = useMemo(() => scene.clone(), [scene]);
  const [x, y, z] = FROM_HEAD;
  useRefit();
  return <primitive object={model} position={[x + at[0], y + at[1], z + at[2]]} />;
}

/** A model that the head carries. The body does not wait for it. */
export function Model(props: Readonly<ModelProps>) {
  return (
    <Suspense fallback={null}>
      <Loaded {...props} />
    </Suspense>
  );
}
