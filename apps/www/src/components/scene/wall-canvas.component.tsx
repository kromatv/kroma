import { type ReactNode, useCallback } from 'react';
import { SceneCanvas } from '#site/components/scene/scene-canvas.component';
import { Studio } from '#site/components/scene/studio.component';
import { usePointing } from '#site/components/scene/use-pointing.hook';
import { FIELD_OF_VIEW, type Frame, wallView } from '#site/lib/wall/view';

export interface WallCanvasProps {
  frame: Frame;
  /** Whether the reader stopped it. */
  isHeld?: boolean;
  /** The wall and what hangs on it. */
  children: ReactNode;
}

/** The dark wall of a cinema, seen from the front. It leans a little after the pointer. */
export function WallCanvas({ frame, isHeld, children }: Readonly<WallCanvasProps>) {
  const pointing = usePointing();
  const view = useCallback(
    (aspect: number, seconds: number) => wallView(frame, aspect, pointing.step(seconds)),
    [frame, pointing],
  );
  return (
    <SceneCanvas fieldOfView={FIELD_OF_VIEW} view={view} isHeld={isHeld}>
      <Studio />
      <directionalLight position={[0, 3, 4]} intensity={0.9} />
      {children}
    </SceneCanvas>
  );
}
