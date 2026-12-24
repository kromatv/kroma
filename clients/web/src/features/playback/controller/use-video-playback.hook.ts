import type { PlaybackMode } from '@kromatv/client/playback';
import { type EngineDecision, restartBudget, type WaitReason } from '@kromatv/core';
import { useCallback, useRef, useState } from 'react';
import type { WebEnginePref } from '#web/features/playback/engine/engine-pref';
import { useFullscreenFrame } from '#web/features/playback/fullscreen-frame.component';
import type { StreamFailure } from '#web/features/playback/engine/stream-failure';
import {
  type AnchoredStream,
  useAnchoredStream,
} from '#web/features/playback/stream/use-anchored-stream.hook';
import { useDirectRescue } from '#web/features/playback/engine/use-direct-rescue.hook';
import { useLostRoute } from '#web/features/playback/engine/use-lost-route.hook';
import { useElementState } from '#web/features/playback/element/use-element-state.hook';
import { useFullscreenState } from '#web/features/playback/element/use-fullscreen-state.hook';
import { useMediaSource } from '#web/features/playback/engine/use-media-source.hook';
import { useStallRecovery } from '#web/features/playback/engine/use-stall-recovery.hook';
import { useTitleAsOpened } from '#web/features/playback/stream/use-title-as-opened.hook';
import { useVideoTransport } from '#web/features/playback/element/use-video-transport.hook';
import { useWaitReason } from '#web/features/playback/element/use-wait-reason.hook';
import type { HeldStart, VideoPlayback } from '#web/features/playback/engine/video-engine';
import type { MovieView } from '#web/shared/lib/connection/api';

function modeOf(decision: EngineDecision): PlaybackMode {
  if (decision.kind === 'direct') {
    return 'direct';
  }
  return decision.aacMaster ? 'transcode' : 'remux';
}

interface Progress {
  playing: boolean;
  reason: WaitReason | null;
  failure: StreamFailure | null;
}

function progressOf({
  playing,
  reason,
  failure,
}: Progress): Pick<VideoPlayback, 'playing' | 'waiting' | 'waitReason'> {
  if (failure !== null) {
    return { playing: false, waiting: false, waitReason: null };
  }
  return { playing, waiting: reason !== null, waitReason: reason };
}

/** The picks that open the stream again where the picture is. For HLS that is
 * also how the sound changes, rather than hls.js's in-place `audioTrack` swap,
 * which can leave the new audio out of sync with the picture. */
function useStreamPicks(
  stream: AnchoredStream,
  getPosition: () => number,
): Pick<VideoPlayback, 'setAudio' | 'setEnginePref'> {
  const { audioIndex, setAudioIndex, decision, restartAt, pickEngine } = stream;
  const setAudio = useCallback(
    (index: number) => {
      if (index === audioIndex) {
        return;
      }
      setAudioIndex(index);
      if (decision.kind !== 'direct') {
        restartAt(Math.floor(getPosition()));
      }
    },
    [audioIndex, setAudioIndex, decision.kind, getPosition, restartAt],
  );
  const setEnginePref = useCallback(
    (pref: WebEnginePref) => {
      pickEngine(pref);
      restartAt(Math.floor(getPosition()));
    },
    [getPosition, restartAt, pickEngine],
  );
  return { setAudio, setEnginePref };
}

/** Owns the `<video>` element: playback state, source decision (direct-play vs
 * HLS remux), fullscreen, and every transport action. Positions are absolute,
 * never relative to the HLS anchor. A `held` viewing waits for a `play()`. */
export function useVideoPlayback(latest: MovieView, held?: HeldStart): VideoPlayback {
  const item = useTitleAsOpened(latest);
  const videoRef = useRef<HTMLVideoElement>(null);
  const frame = useFullscreenFrame();
  const stream = useAnchoredStream(item, held);
  const { decision, anchor, baseSec, restartAt, failure, mounted } = stream;
  const [restarts] = useState(restartBudget);

  const { setReady, knownDurationMs, playing, ...element } = useElementState({
    videoRef,
    mounted,
    baseSec,
    durationMs: item.durationMs ?? 0,
    serverDurSec: stream.serverDurSec,
    autoplay: !held,
    onPlaying: restarts.refill,
  });
  const transport = useVideoTransport({
    videoRef,
    frame,
    decisionKind: decision.kind,
    baseSec,
    anchor,
    knownDurationMs,
    setAnchor: restartAt,
  });
  const { getPosition } = transport;
  const source = useMediaSource({ videoRef, item, stream, restarts, getPosition, setReady });
  const attaching = stream.bootAnchor === null || !stream.srcReady;
  const stuck = useStallRecovery({
    videoRef,
    hlsRef: source.hlsRef,
    shakaRef: source.shakaRef,
    baseSec,
    active: element.ready && stream.srcReady && playing,
    onRestart: restartAt,
  });
  const reason = useWaitReason({
    videoRef,
    intent: playing,
    attaching,
    stuck,
    remount: mounted,
  });
  const fs = useFullscreenState();
  useDirectRescue(videoRef, stream);
  useLostRoute(source, stream.reopenAt, getPosition);

  const mode = modeOf(decision);
  return {
    videoRef,
    ...element,
    ...transport,
    ...source,
    ...useStreamPicks(stream, getPosition),
    ...progressOf({ playing, reason, failure }),
    failure,
    mode,
    aac: mode === 'transcode',
    fs,
    nativeSource: stream.nativeSource,
    enginePref: stream.enginePref,
    audioTracks: stream.audioTracks,
    audioIndex: stream.audioIndex,
    anchor,
    mounted,
    baseSec,
  };
}
