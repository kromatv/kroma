import type { PlaybackMode } from '@kromatv/client/playback';
import { audioTrackLabel, declaredAspect } from '@kromatv/core';
import { type PlayerController, type SubtitleGenBundle, useAudioFilter, useT } from '@kromatv/ui';
import { type RefObject, useMemo } from 'react';
import { isWebEnginePref } from '#web/features/playback/engine/engine-pref';
import { engineChoices, failureCopy, qualityChoices } from '#web/features/playback/player-choices';
import { useEndedNonce } from '#web/features/playback/element/use-ended-nonce.hook';
import { usePictureAspect } from '#web/features/playback/element/use-picture-aspect.hook';
import { usePictureInPicture } from '#web/features/playback/element/use-picture-in-picture.hook';
import { useRememberedAudio } from '#web/features/playback/stream/use-remembered-audio.hook';
import { useScrubPreview } from '#web/features/playback/use-scrub-preview.hook';
import { useVideoPlayback } from '#web/features/playback/controller/use-video-playback.hook';
import {
  useVolumeBoost,
  VOLUME_BOOST_MAX,
} from '#web/features/playback/element/use-volume-boost.hook';
import { useWebStats } from '#web/features/playback/stats/use-web-stats.hook';
import { useWebSubtitles } from '#web/features/playback/subtitles/use-web-subtitles.hook';
import type { HeldStart, VideoPlayback } from '#web/features/playback/engine/video-engine';
import type { MovieView } from '#web/shared/lib/connection/api';

export interface WebController {
  controller: PlayerController;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The key the `<video>` is mounted under: a new anchor or another sound is a
   * new element. */
  surfaceKey: string;
  pb: VideoPlayback;
  subtitleGen: SubtitleGenBundle;
  subtitleLabel: string;
  audioLabel: string | undefined;
  playbackMode: PlaybackMode;
}

/**
 * Adapts the web engine (`useVideoPlayback`) + subtitle / audio-filter /
 * scrub / stats state into the shared {@link PlayerController} the unified
 * `<Player>` consumes. Everything web-specific (HLS remux, PiP-as-shell, the
 * one-shot bitrate probe) is hidden behind the contract. `gain` lowers the
 * film without moving the volume the person set (1 = as set).
 */
export function useWebController(item: MovieView, held?: HeldStart, gain = 1): WebController {
  const t = useT();
  const pb = useVideoPlayback(item, held);
  const { videoRef, audioTracks, audioIndex, mode } = pb;
  const surfaceKey = `${pb.anchor}:${audioIndex}`;
  const subs = useWebSubtitles(item, t);
  const loud = useVolumeBoost(pb);
  const filter = useAudioFilter(videoRef, surfaceKey, loud.boost * gain);
  const setAudio = useRememberedAudio(pb);
  const scrub = useScrubPreview(pb.seekTo);
  const pip = usePictureInPicture(videoRef, surfaceKey);
  const decodedAspect = usePictureAspect(videoRef, surfaceKey);
  const endedNonce = useEndedNonce(videoRef, surfaceKey);
  const getStats = useWebStats(item, pb, t);
  const qualities = useMemo(() => qualityChoices(t, item, mode), [t, item, mode]);
  const engines = useMemo(() => engineChoices(t), [t]);

  const controller: PlayerController = {
    ...scrub,
    ...failureCopy(t, pb.failure),
    cur: pb.cur,
    dur: pb.dur,
    bufEnd: pb.bufEnd,
    anchor: pb.baseSec,
    playing: pb.playing,
    waiting: pb.waiting,
    waitReason: pb.waitReason ?? undefined,
    ready: pb.ready,
    endedNonce,
    surface: 'video',
    // The element wins as soon as it can answer; the catalog's shape lets the
    // chrome hug the picture before a frame is decoded.
    aspect: decodedAspect ?? declaredAspect(item),
    togglePlay: pb.togglePlay,
    seekTo: pb.seekTo,
    skip: pb.skip,
    volume: loud.volume,
    volumeMax: filter.supported ? VOLUME_BOOST_MAX : 1,
    muted: pb.muted,
    setVolume: loud.setVolume,
    toggleMute: pb.toggleMute,
    rate: pb.rate,
    setRate: pb.applyRate,
    audioTracks,
    audioIndex,
    setAudio,
    subtitles: subs.subtitles,
    subtitleIndex: subs.activeIndex,
    setSubtitle: subs.setActive,
    markSubtitleFailed: subs.markFailed,
    qualities,
    qualityId: 'auto',
    setQuality: () => undefined,
    engines,
    engineId: pb.enginePref,
    setEngine: (id: string) => {
      if (isWebEnginePref(id)) {
        pb.setEnginePref(id);
      }
    },
    audioFilter: filter.mode,
    setAudioFilter: filter.setMode,
    audioFilterSupported: filter.supported,
    pipActive: pip.active,
    togglePip: pip.toggle,
    fullscreen: pb.fs,
    toggleFullscreen: pb.toggleFullscreen,
    getStats,
  };

  return {
    controller,
    videoRef,
    surfaceKey,
    pb,
    subtitleGen: subs.subtitleGen,
    subtitleLabel: subs.label,
    audioLabel: audioTrackLabel(
      t,
      audioTracks.find((track) => track.index === audioIndex),
    ),
    playbackMode: mode,
  };
}
