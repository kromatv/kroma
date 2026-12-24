import { useCallback, useEffect } from 'react';
import { nativePositionSec, seekTo, setAudio, setFilter } from './controls';
import { togglePlay } from './native-clock';
import { shutdownEngine } from './shutdown';
import { type AudioFilterMode, type EngineRig, isLive, patchPlayer, positionOf } from './types';

export interface Controls {
  togglePlay: () => void;
  seekTo: (abs: number) => void;
  skip: (delta: number) => void;
  setAudio: (index: number) => void;
  setFilter: (mode: AudioFilterMode) => void;
  setRate: (rate: number) => void;
  shutdown: () => void;
  positionSec: () => number;
}

// With background playback + Now Playing enabled the native player can
// outlive both the unmount and the modal dismissal, so every exit path
// (back button, up-next, beforeRemove, unmount) calls this to silence it.
function useShutdown({ player, core }: EngineRig): () => void {
  const shutdown = useCallback(() => shutdownEngine(core, player), [player, core]);
  useEffect(() => shutdown, [shutdown]);
  return shutdown;
}

function useTransport({ player, core, show }: EngineRig) {
  const toggle = useCallback(() => {
    if (isLive(core)) {
      togglePlay(player);
    }
  }, [player, core]);
  const setRate = useCallback(
    (rate: number) => {
      if (isLive(core)) {
        patchPlayer(player, { playbackRate: rate });
        show({ rate });
      }
    },
    [player, core, show],
  );
  const positionSec = useCallback(() => nativePositionSec(core, player), [core, player]);
  return { togglePlay: toggle, setRate, positionSec };
}

/** Everything the player's controls can ask of the engine, for a title of
 * `durSec` seconds. */
export function useEngineControls(
  rig: EngineRig,
  { durSec, directPlayable }: Readonly<{ durSec: number; directPlayable: boolean }>,
): Controls {
  const shutdown = useShutdown(rig);
  const transport = useTransport(rig);
  const seek = useCallback((abs: number) => seekTo(rig, durSec, abs), [rig, durSec]);
  const skip = useCallback((delta: number) => seek(positionOf(rig.core) + delta), [rig, seek]);
  const chooseAudio = useCallback((index: number) => setAudio(rig, index), [rig]);
  const chooseFilter = useCallback(
    (filter: AudioFilterMode) => setFilter(rig, filter, directPlayable),
    [rig, directPlayable],
  );
  return {
    ...transport,
    seekTo: seek,
    skip,
    setAudio: chooseAudio,
    setFilter: chooseFilter,
    shutdown,
  };
}
