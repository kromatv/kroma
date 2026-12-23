import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect } from 'react';
import { Family } from '#site/components/house/family.component';
import { moveTag, restTag, type Tags } from '#site/components/house/name-tags.component';
import { Rooms } from '#site/components/house/rooms.component';
import { SceneCanvas } from '#site/components/scene/scene-canvas.component';
import { byTheBench } from '#site/lib/house/bench';
import type { Looking } from '#site/lib/house/look';
import { placeOf } from '#site/lib/house/names';
import { LANTERN } from '#site/lib/house/plan';
import { FIELD_OF_VIEW, type Shape, shapeOf, viewOf } from '#site/lib/house/view';

/** Keeps every name next to what it names. */
function useTags(tags: Tags, shape: Shape) {
  useEffect(() => {
    const written = tags.current;
    return () => written.forEach(restTag);
  }, [tags]);
  useFrame(({ camera }) => {
    camera.updateMatrixWorld();
    for (const [name, tag] of tags.current) {
      moveTag(tag, placeOf(name, shape, camera));
    }
  });
}

function Scene({ tags }: Readonly<{ tags: Tags }>) {
  const shape = shapeOf(useThree(({ size }) => size.width / size.height));
  useTags(tags, shape);
  return (
    <>
      <hemisphereLight args={['#c9d4ff', '#26263a', 0.75]} />
      <directionalLight color="#ffe9d2" intensity={1.15} position={[-2, 4, 5]} />
      <directionalLight color="#a9bcff" intensity={0.6} position={[4, 2, 3]} />
      <Rooms key={shape} shape={shape} />
      <pointLight
        color="#ffbe78"
        intensity={5}
        position={byTheBench(LANTERN, shape)}
        distance={6}
        decay={1.6}
      />
      <Family shape={shape} />
    </>
  );
}

/** The house where KROMA runs, seen as the reader turns it. */
export function LiveHouse({ looking, tags }: Readonly<{ looking: Looking; tags: Tags }>) {
  const view = useCallback(
    (aspect: number, seconds: number) => viewOf(aspect, looking.step(seconds)),
    [looking],
  );
  return (
    <SceneCanvas fieldOfView={FIELD_OF_VIEW} view={view}>
      <Scene tags={tags} />
    </SceneCanvas>
  );
}
