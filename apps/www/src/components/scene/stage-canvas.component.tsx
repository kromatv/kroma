import { type ReactNode, useCallback } from 'react';
import { SceneCanvas } from '#site/components/scene/scene-canvas.component';
import { Studio } from '#site/components/scene/studio.component';
import { usePointing } from '#site/components/scene/use-pointing.hook';
import { FIELD_OF_VIEW, type Framings, stageView } from '#site/lib/scene/stage-view';

export interface StageCanvasProps {
  /** One object for the whole life of the scene. */
  framings: Framings;
  /** What lights it. Defaults to the lamps of a photographer. */
  lights?: ReactNode;
  /** Whether the reader stopped it. */
  isHeld?: boolean;
  /** The floor and what stands on it. */
  children: ReactNode;
}

function StudioLights() {
  return (
    <>
      <Studio />
      <directionalLight position={[-3, 4, 4]} intensity={0.8} />
    </>
  );
}

const STUDIO = <StudioLights />;

/** A dark stage seen from the front. The camera goes around it a little, after the pointer. */
export function StageCanvas({
  framings,
  lights = STUDIO,
  isHeld,
  children,
}: Readonly<StageCanvasProps>) {
  const pointing = usePointing();
  const view = useCallback(
    (aspect: number, seconds: number) => stageView(framings, aspect, pointing.step(seconds)),
    [framings, pointing],
  );
  return (
    <SceneCanvas fieldOfView={FIELD_OF_VIEW} view={view} lights={lights} isHeld={isHeld}>
      {children}
    </SceneCanvas>
  );
}
