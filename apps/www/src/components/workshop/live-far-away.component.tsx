import { Kromie } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useCallback, useEffect, useRef } from 'react';
import { type Group, MathUtils, Vector3 } from 'three';
import { Podium } from '#site/components/scene/podium.component';
import { SceneCanvas } from '#site/components/scene/scene-canvas.component';
import { type Drawn, watchHairs } from '#site/lib/workshop/drawn';

const FIELD_OF_VIEW = 24;

/** How fast the camera gets to where the reader sends it. */
const PACE = 7;

const LIGHTS = <Kromie.Lights />;

export interface LiveFarAwayProps {
  /** Metres from the camera to the Kromie. */
  away: number;
  onDrawn: (drawn: Drawn) => void;
}

function Watched({ onDrawn }: Readonly<Pick<LiveFarAwayProps, 'onDrawn'>>) {
  const kromie = useRef<Group>(null);
  useEffect(() => (kromie.current ? watchHairs(kromie.current, onDrawn) : undefined), [onDrawn]);
  return (
    <group ref={kromie}>
      <Kromie.Root who="vio" mood="happy" move="dance">
        <Kromie.Headphones />
      </Kromie.Root>
    </group>
  );
}

/** A Kromie that dances, with a camera that goes away from it. */
export function LiveFarAway({ away, onDrawn }: Readonly<LiveFarAwayProps>) {
  const is = useRef(away);
  const view = useCallback(
    (_: number, seconds: number) => {
      is.current = MathUtils.damp(is.current, away, PACE, seconds);
      return {
        from: new Vector3(0, 0.33 + 0.08 * is.current, is.current),
        at: new Vector3(0, 0.33, 0),
      };
    },
    [away],
  );
  return (
    <SceneCanvas fieldOfView={FIELD_OF_VIEW} view={view} lights={LIGHTS}>
      <Podium radius={0.42} tall={0.05} color={WHEEL_COLORS[5]} />
      <Kromie.Set>
        <Watched onDrawn={onDrawn} />
      </Kromie.Set>
    </SceneCanvas>
  );
}
