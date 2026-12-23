import type { ItemId } from '@kromatv/client/media';
import { useAudioFilter } from '@kromatv/ui';
import { useEffect } from 'react';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';

/** The sound filter of a title, one stored mode for every engine: the page
 * filters its own `<video>`, and a native plane is told the mode and says
 * whether it can apply it. */
export function useEngineFilter(pb: Playback, itemId: ItemId) {
  const { surface, setAudioFilter: pushToEngine } = pb;
  const { mode, setMode, supported } = useAudioFilter(pb.videoRef, `${itemId}:${surface}`);
  useEffect(() => {
    if (surface !== 'video') {
      pushToEngine(mode);
    }
  }, [surface, pushToEngine, mode]);
  return {
    audioFilter: mode,
    setAudioFilter: setMode,
    audioFilterSupported: surface === 'video' ? supported : pb.audioFilterSupported,
  };
}
