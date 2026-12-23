import { volumeStep } from '../lib/fmt';
import type { StageFlash } from '../parts/stage-flash';
import type { PlayerController } from '../types';
import { type SeekPress, useSeekNudge } from './use-seek-nudge.hook';
import { useVolumeFlash } from './use-volume-flash.hook';

export interface PlayerNudges {
  seek: (dir: -1 | 1, press: SeekPress) => void;
  setVolume: (level: number) => void;
  /** One 5% step of volume. */
  stepVolume: (dir: -1 | 1) => void;
  /** What the last nudge leaves over the picture for a moment. */
  flash: StageFlash | null;
}

/** The seeks and volume steps of a key, each echoed over the picture. */
export function usePlayerNudges(controller: PlayerController): PlayerNudges {
  const { nudge, burst } = useSeekNudge(controller);
  const volumeFlash = useVolumeFlash();
  const setVolume = (level: number) => {
    controller.setVolume(level);
    volumeFlash.show(level);
  };
  return {
    seek: nudge,
    setVolume,
    stepVolume: (dir) => setVolume(volumeStep(controller.volume, dir, controller.volumeMax)),
    flash: burst ? { kind: 'seek', ...burst } : volumeFlash.flash,
  };
}
