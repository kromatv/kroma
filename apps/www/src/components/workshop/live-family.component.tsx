import { Kromie } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useThree } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { Podium } from '#site/components/scene/podium.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { shapeOf } from '#site/lib/scene/stage-view';
import { FRAMINGS, PLACES, STEP } from '#site/lib/workshop/family';

const LIGHTS = <Kromie.Lights />;

const SIX: readonly ReactNode[] = [
  <Kromie.Root key="coco" who="coco" mood="joy" move="wave">
    <Kromie.Halo />
    <Kromie.Cap />
  </Kromie.Root>,
  <Kromie.Root key="pop" who="pop" mood="laugh">
    <Kromie.Halo />
    <Kromie.Popcorn />
  </Kromie.Root>,
  <Kromie.Root key="kiwi" who="kiwi" mood="think" move="think">
    <Kromie.Halo />
    <Kromie.Glasses />
  </Kromie.Root>,
  <Kromie.Root key="azu" who="azu" mood="star" move="cheer">
    <Kromie.Halo />
    <Kromie.Beanie />
  </Kromie.Root>,
  <Kromie.Root key="indi" who="indi" mood="cheeky">
    <Kromie.Halo />
    <Kromie.Crown />
  </Kromie.Root>,
  <Kromie.Root key="vio" who="vio" mood="happy" move="dance">
    <Kromie.Halo />
    <Kromie.Headphones />
  </Kromie.Root>,
];

function Six() {
  const shape = shapeOf(useThree(({ size }) => size.width / size.height));
  return PLACES[shape].map(([x, y, z], at) => (
    <group key={WHEEL_COLORS[at]} position={[x, y, z]}>
      <Podium radius={STEP.radius} tall={STEP.tall + y} color={WHEEL_COLORS[at] ?? ''} />
      {SIX[at]}
    </group>
  ));
}

/** The six Kromies, each on a step of its own. */
export function LiveFamily() {
  return (
    <StageCanvas framings={FRAMINGS} lights={LIGHTS}>
      <Kromie.Set>
        <Six />
      </Kromie.Set>
    </StageCanvas>
  );
}
