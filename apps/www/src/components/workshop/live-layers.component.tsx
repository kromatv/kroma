import { Kromie } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useEffect, useRef } from 'react';
import type { Group } from 'three';
import { Podium } from '#site/components/scene/podium.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import type { Framings } from '#site/lib/scene/stage-view';
import { showBones } from '#site/lib/workshop/bones';
import { type Layer, undress } from '#site/lib/workshop/layers';

const FRAMINGS: Framings = {
  wide: { across: 1.2, tall: 0.92, middle: 0.31 },
  tall: { across: 0.95, tall: 0.92, middle: 0.31 },
};

export interface LiveLayersProps {
  upTo: Layer;
}

function Undressed({ upTo }: Readonly<LiveLayersProps>) {
  const kromie = useRef<Group>(null);
  const lamps = upTo === 'light' ? 1 : 0;
  useEffect(() => {
    if (!kromie.current) {
      return undefined;
    }
    undress(kromie.current, upTo);
    return upTo === 'bones' ? showBones(kromie.current) : undefined;
  }, [upTo]);
  return (
    <Kromie.Set lamps={lamps}>
      <group ref={kromie}>
        <Kromie.Root who="azu" mood="joy" move="wave">
          {lamps ? <Kromie.Halo /> : null}
        </Kromie.Root>
      </group>
    </Kromie.Set>
  );
}

/** A Kromie on its step, with as many of its layers as the reader asked for. */
export function LiveLayers({ upTo }: Readonly<LiveLayersProps>) {
  return (
    <StageCanvas framings={FRAMINGS} lights={<Kromie.Lights />}>
      <Podium radius={0.42} tall={0.05} color={WHEEL_COLORS[3]} />
      <Undressed upTo={upTo} />
    </StageCanvas>
  );
}
