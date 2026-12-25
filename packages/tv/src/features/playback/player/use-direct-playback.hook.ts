import type { KromaClient } from '@kromatv/client';
import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import { audioTracksOf, declaredAspect } from '@kromatv/core';
import type { AudioFilterMode, PlaneRect } from '@kromatv/ui';
import { useRef } from 'react';
import {
  type EngineLifecycle,
  useEngineLifecycle,
} from '#tv/features/playback/player/use-engine-lifecycle.hook';
import { useReportedViewing } from '#tv/features/playback/player/use-reported-viewing.hook';
import { useResumeAndPersist } from '#tv/features/playback/player/use-resume-and-persist.hook';
import {
  type SeekGesture,
  useSeekGesture,
} from '#tv/features/playback/player/use-seek-gesture.hook';
import { useTransport } from '#tv/features/playback/player/use-transport.hook';

type Lifecycle = Omit<
  EngineLifecycle,
  'decodedAspect' | 'setCur' | 'playbackMode' | 'deviceLabel' | 'durationSec'
>;
type Transport = Omit<ReturnType<typeof useTransport>, 'runtime'>;

export interface Playback extends Lifecycle, Transport, SeekGesture {
  objectRef: React.RefObject<HTMLObjectElement | null>;
  setPlaneRect: (rect: PlaneRect | null) => void;
  setAudioFilter: (mode: AudioFilterMode) => void;
  terminated: string | null;
  /** The picture's display ratio, from the decoder where a backend can read it
   *  and from the catalog otherwise; undefined when neither knows. */
  aspect: number | undefined;
  audioTracks: AudioTrack[];
}

/**
 * Play a media item on the TV: a compatible MP4 direct-plays in `<video>`, everything
 * else uses the complete-VOD HLS master. Resume and progress are persisted.
 */
export function useDirectPlayback(
  client: KromaClient,
  item: MediaItem,
  audioLanguage?: string | null,
): Playback {
  const objectRef = useRef<HTMLObjectElement>(null);
  const engine = useEngineLifecycle(client, item, audioLanguage);
  const { engineRef, playing, endedNonce } = engine;
  const { runtime, ...transport } = useTransport(engine);
  const { getPosition, seekTo } = transport;

  useResumeAndPersist(client, item, {
    getPosition,
    getDuration: runtime,
    paused: !playing,
    endedNonce,
  });
  const terminated = useReportedViewing(client, item, { ...engine, getPosition });
  const gesture = useSeekGesture({ duration: runtime, seekTo });

  const setPlaneRect = (rect: PlaneRect | null) => {
    engineRef.current?.setRect?.(rect);
  };
  const setAudioFilter = (mode: AudioFilterMode) => {
    engineRef.current?.setAudioFilter?.(mode);
  };

  return {
    ...engine,
    ...transport,
    ...gesture,
    objectRef,
    setPlaneRect,
    setAudioFilter,
    terminated,
    aspect: engine.decodedAspect ?? declaredAspect(item),
    audioTracks: audioTracksOf(item),
  };
}
