import { useEffect } from 'react';
import { STAGE_THINGS, type StageFilm } from '#site/components/download/stage/stage-things';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { STAGE_FRAMINGS, type StageId } from '#site/lib/download-stage/plan';

export interface LiveStageProps extends StageFilm {
  stage: StageId;
  /** Told what stands there once it can be seen, and nothing once the scene is gone. */
  onArrive: (stage: StageId | null) => void;
}

function Arrival({ stage, onArrive }: Readonly<Pick<LiveStageProps, 'stage' | 'onArrive'>>) {
  useEffect(() => onArrive(stage), [stage, onArrive]);
  return null;
}

/** One device alone on a polished floor. */
export function LiveStage({ stage, onArrive, ...film }: Readonly<LiveStageProps>) {
  const Things = STAGE_THINGS[stage];
  useEffect(() => () => onArrive(null), [onArrive]);
  return (
    <StageCanvas framings={STAGE_FRAMINGS[stage]}>
      <MirrorFloor wide={9} deep={7} />
      <Things key={stage} {...film} />
      <Arrival stage={stage} onArrive={onArrive} />
    </StageCanvas>
  );
}
