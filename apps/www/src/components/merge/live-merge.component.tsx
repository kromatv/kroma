import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { type RefObject, useMemo, useRef } from 'react';
import { TextureLoader } from 'three';
import { AppTile } from '#site/components/merge/app-tile.component';
import { TheOne } from '#site/components/merge/the-one.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { onStage } from '#site/components/scene/on-stage';
import { FRAMINGS, LARGER, OPENS_AT, PLACES } from '#site/lib/merge/merge';
import { picture } from '#site/lib/pictures';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import { shapeOf } from '#site/lib/scene/stage-view';

function Seven({ clock }: Readonly<{ clock: RefObject<number> }>) {
  const loaded = useLoader(TextureLoader, picture('seven-apps'));
  const shape = useThree(({ size }) => shapeOf(size.width / size.height));
  const sheet = useMemo(() => {
    inItsColors(loaded);
    return loaded;
  }, [loaded]);
  return PLACES[shape].map((at, app) => (
    <AppTile key={at.join()} app={app} at={at} larger={LARGER[shape]} sheet={sheet} clock={clock} />
  ));
}

function Scene() {
  const clock = useRef(OPENS_AT);
  useFrame((_, seconds) => {
    clock.current += seconds;
  }, -1);
  return (
    <>
      <MirrorFloor wide={11} deep={7} />
      <Seven clock={clock} />
      <TheOne clock={clock} />
    </>
  );
}

/** Seven programs above a dark floor slide together and become KROMA, whose light fills the
 *  stage. */
export const LiveMerge = onStage(FRAMINGS, Scene);
