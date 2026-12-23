import { useEffect, useMemo } from 'react';
import { Vector3 } from 'three';
import { Arc as Thread } from '#site/lib/scene/arc';

type Spot = readonly [x: number, y: number, z: number];

export interface ArcProps {
  from: Spot;
  /** What bends it: it passes half as high as this. */
  over: Spot;
  to: Spot;
  /** Six, from one end to the other. */
  colors: readonly string[];
}

/** A thread of light between two things. Give it the same `colors` at every render, and a `key`
 *  that changes with its way. */
export function Arc({ from, over, to, colors }: Readonly<ArcProps>) {
  const way = [from, over, to].flat().join();
  const thread = useMemo(() => {
    const [a, b, c, d, e, f, g, h, i] = way.split(',').map(Number);
    return new Thread([new Vector3(a, b, c), new Vector3(d, e, f), new Vector3(g, h, i)], colors);
  }, [way, colors]);
  useEffect(() => () => thread.dispose(), [thread]);
  return <primitive object={thread} />;
}
