import type { ItemId } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useAudioFilter } from '@kromatv/ui';
import { useEffect } from 'react';
import { tellsFilter } from '#tv/features/playback/player/opening-filter';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';

/** The sound filter of a title, one stored mode for every engine: the page
 * filters its own `<video>`, and any other engine is told the mode and says
 * whether it can apply it. */
export function useEngineFilter(pb: Playback, itemId: ItemId) {
  const { surface, setAudioFilter: pushToEngine } = pb;
  const { mode, setMode, supported } = useAudioFilter(pb.videoRef, `${itemId}:${surface}`);
  const isTold = tellsFilter({ surface, hasKv1: useFlag('kv1') });
  useEffect(() => {
    if (isTold) {
      pushToEngine(mode);
    }
  }, [isTold, pushToEngine, mode]);
  return {
    audioFilter: mode,
    setAudioFilter: setMode,
    audioFilterSupported: (surface === 'video' && supported) || (isTold && pb.audioFilterSupported),
  };
}
