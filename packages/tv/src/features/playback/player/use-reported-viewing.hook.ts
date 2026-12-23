import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { audioTrackLabel, audioTracksOf } from '@kromatv/core';
import { usePlaybackHeartbeat, useT } from '@kromatv/ui';
import { useState } from 'react';
import type { EngineLifecycle } from '#tv/features/playback/player/use-engine-lifecycle.hook';

type Viewing = Pick<
  EngineLifecycle,
  'engineRef' | 'playing' | 'waiting' | 'audioIndex' | 'playbackMode' | 'deviceLabel'
> & { getPosition: () => number };

const REPORTER = { player: 'KROMA TV', idPrefix: 'tv' };

function stateOf({ playing, waiting }: Viewing) {
  if (!playing) {
    return 'paused';
  }
  return waiting ? 'buffering' : 'playing';
}

/** Tells the server what the television plays while it plays it. Answers with what the
 * server said when it ended the viewing, which pauses the engine, and null until then. */
export function useReportedViewing(
  client: KromaClient,
  item: MediaItem,
  viewing: Viewing,
): string | null {
  const t = useT();
  const [terminated, setTerminated] = useState<string | null>(null);
  const { engineRef, playing, waiting, audioIndex } = viewing;
  const heard = audioTracksOf(item).find((track) => track.index === audioIndex);

  usePlaybackHeartbeat({
    ...REPORTER,
    client,
    enabled: client.hasAuth,
    eventsToken: () => client.sessionToken,
    itemId: item.id,
    durationMs: item.durationMs ?? null,
    getPosition: viewing.getPosition,
    getState: () => stateOf(viewing),
    getAudio: () => audioTrackLabel(t, heard),
    pingSignal: `${playing}|${waiting}|${audioIndex}`,
    mode: viewing.playbackMode,
    device: viewing.deviceLabel,
    eventsBaseUrl: client.baseUrl,
    onTerminated: (message) => {
      engineRef.current?.pause();
      setTerminated(message.trim());
    },
  });

  return terminated;
}
