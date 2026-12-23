import type { KromaClient } from '@kromatv/client';
import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import { audioTracksOf, type DirectPlayVerdict, declaredAspect } from '@kromatv/core';
import type { AudioFilterMode, PlaneRect } from '@kromatv/ui';
import { useCallback, useRef } from 'react';
import type { EnginePref } from '#tv/shared/settings/engine-pref';
import type { PlayerFailure, Surface, TvEngine } from '#tv/shared/playback/engine';
import { useEngineLifecycle } from '#tv/features/playback/player/use-engine-lifecycle.hook';
import { useReportedViewing } from '#tv/features/playback/player/use-reported-viewing.hook';
import { useResumeAndPersist } from '#tv/features/playback/player/use-resume-and-persist.hook';
import { useSeekGesture } from '#tv/features/playback/player/use-seek-gesture.hook';
import { useTransport } from '#tv/features/playback/player/use-transport.hook';

export type { Surface };

export interface Playback {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  engineRef: React.RefObject<TvEngine | null>;
  objectRef: React.RefObject<HTMLObjectElement | null>;
  surface: Surface;
  enginePref: EnginePref;
  setEngine: (p: EnginePref) => void;
  setPlaneRect: (rect: PlaneRect | null) => void;
  setAudioFilter: (mode: AudioFilterMode) => void;
  audioFilterSupported: boolean;
  rateSupported: boolean;
  verdict: DirectPlayVerdict | null;
  error: PlayerFailure | null;
  terminated: string | null;
  ready: boolean;
  playing: boolean;
  waiting: boolean;
  cur: number;
  dur: number;
  bufEnd: number | null;
  resumedAt: number | null;
  /** The picture's display ratio, from the decoder where a backend can read it
   *  and from the catalog otherwise; undefined when neither knows. */
  aspect: number | undefined;
  audioTracks: AudioTrack[];
  audioIndex: number;
  setAudio: (index: number) => void;
  togglePlay: () => void;
  seek: (delta: number) => void;
  seekTo: (absSec: number) => void;
  getPosition: () => number;
  seekScrub: (absSec: number | null) => void;
  seekScrubCommit: () => void;
  seekPreview: number | null;
  endedNonce: number;
  seekNonce: number;
  surfaceNonce: number;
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
  const { videoRef, engineRef, playing, endedNonce } = engine;
  const { getPosition, runtime, seekTo, togglePlay, seek, seekNonce } = useTransport(engine);

  useResumeAndPersist(client, item, {
    getPosition,
    getDuration: runtime,
    paused: !playing,
    endedNonce,
  });
  const terminated = useReportedViewing(client, item, { ...engine, getPosition });
  const gesture = useSeekGesture({ duration: runtime, seekTo });

  const setPlaneRect = useCallback(
    (rect: PlaneRect | null) => {
      engineRef.current?.setRect?.(rect);
    },
    [engineRef],
  );
  const setAudioFilter = useCallback(
    (mode: AudioFilterMode) => {
      engineRef.current?.setAudioFilter?.(mode);
    },
    [engineRef],
  );

  return {
    videoRef,
    objectRef,
    engineRef,
    surface: engine.surface,
    enginePref: engine.enginePref,
    setEngine: engine.setEngine,
    setPlaneRect,
    setAudioFilter,
    audioFilterSupported: engine.audioFilterSupported,
    rateSupported: engine.rateSupported,
    verdict: engine.verdict,
    error: engine.error,
    terminated,
    ready: engine.ready,
    playing,
    waiting: engine.waiting,
    cur: engine.cur,
    dur: engine.dur,
    bufEnd: engine.bufEnd,
    resumedAt: engine.resumedAt,
    aspect: engine.decodedAspect ?? declaredAspect(item),
    audioTracks: audioTracksOf(item),
    audioIndex: engine.audioIndex,
    setAudio: engine.pickAudio,
    togglePlay,
    seek,
    seekTo,
    getPosition,
    seekScrub: gesture.scrub,
    seekScrubCommit: gesture.commit,
    seekPreview: gesture.preview,
    endedNonce,
    seekNonce,
    surfaceNonce: engine.surfaceNonce,
  };
}
