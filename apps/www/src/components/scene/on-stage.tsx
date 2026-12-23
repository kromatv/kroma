import type { ComponentType } from 'react';
import { StageCanvas, type StageCanvasProps } from '#site/components/scene/stage-canvas.component';

/** A live scene: things on a dark stage, which is seen like this. */
export function onStage<Props extends object>(
  framings: StageCanvasProps['framings'],
  Things: ComponentType<Props>,
) {
  return function OnStage(props: Props) {
    return (
      <StageCanvas framings={framings}>
        <Things {...props} />
      </StageCanvas>
    );
  };
}
