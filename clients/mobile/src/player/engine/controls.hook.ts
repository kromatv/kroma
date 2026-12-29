import type { PictureQuality } from '@kromatv/core';
import type { AudioFilterMode } from '@kromatv/ui';
import { useCallback, useEffect } from 'react';
import { nativePositionSec, seekTo, setAudio, setServed } from './controls';
import { togglePlay } from './native-clock';
import { shutdownEngine } from './shutdown';
import { type EngineRig, isLive, patchPlayer, positionOf } from './types';

export interface Controls {
  togglePlay: () => void;
  seekTo: (abs: number) => void;
  skip: (delta: number) => void;
  setAudio: (index: number) => void;
  setFilter: (mode: AudioFilterMode) => void;
  setQuality: (quality: PictureQuality) => void;
  setRate: (rate: number) => void;
  shutdown: () => void;
  positionSec: () => number;
}

// With background playback the native player outlives the unmount, so every way out silences it.
function useShutdown({ player, core }: EngineRig): () => void {
  const shutdown = useCallback(() => shutdownEngine(core, player), [player, core]);
  useEffect(() => shutdown, [shutdown]);
  return shutdown;
}

function useTransport({ player, core, show }: EngineRig) {
  const toggle = () => {
    if (isLive(core)) {
      togglePlay(player);
    }
  };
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
    (filter: AudioFilterMode) => setServed(rig, { filter }, directPlayable),
    [rig, directPlayable],
  );
  const chooseQuality = useCallback(
    (quality: PictureQuality) => setServed(rig, { quality }, directPlayable),
    [rig, directPlayable],
  );
  return {
    ...transport,
    seekTo: seek,
    skip,
    setAudio: chooseAudio,
    setFilter: chooseFilter,
    setQuality: chooseQuality,
    shutdown,
  };
}
