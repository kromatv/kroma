import { useEffect, useState } from 'react';

/** Looking at the still, getting the film, seen, giving the still back, and done with for good. */
type ClipStage = 'waiting' | 'called' | 'shown' | 'ending' | 'over';

interface ClipStageOptions {
  /** How long the still is looked at first, in ms. */
  delay: number;
  fadeMs: number;
  /** Keeps a clip that waits from being called. */
  paused: boolean;
  /** Gives the still back. A clip that had not ended can be called again after. */
  leaving: boolean;
}

const hasEnded = (stage: ClipStage): boolean => stage === 'ending' || stage === 'over';

const backToStill = (stage: ClipStage): ClipStage => (hasEnded(stage) ? 'over' : 'waiting');

const seen = (stage: ClipStage): ClipStage => (stage === 'called' ? 'shown' : stage);

const end = (stage: ClipStage): ClipStage =>
  stage === 'shown' || stage === 'ending' ? 'ending' : 'over';

/** Where a clip is between the still it is laid on and its end. */
export function useClipStage({ delay, fadeMs, paused, leaving }: Readonly<ClipStageOptions>) {
  const [stage, setStage] = useState<ClipStage>('waiting');
  const waits = stage === 'waiting' && !paused && !leaving;
  const fades = leaving || stage === 'ending';

  useEffect(() => {
    if (!waits) {
      return undefined;
    }
    const looked = setTimeout(() => setStage('called'), delay);
    return () => clearTimeout(looked);
  }, [waits, delay]);

  useEffect(() => {
    if (!fades) {
      return undefined;
    }
    const gone = setTimeout(() => setStage(backToStill), fadeMs);
    return () => clearTimeout(gone);
  }, [fades, fadeMs]);

  useEffect(() => () => setStage(backToStill), []);

  return {
    shown: stage === 'shown' && !leaving,
    drawn: stage !== 'waiting' && stage !== 'over',
    ended: hasEnded(stage),
    show: () => setStage(seen),
    finish: () => setStage(end),
  };
}
