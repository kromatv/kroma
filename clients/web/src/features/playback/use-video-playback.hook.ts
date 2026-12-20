import type { PlaybackMode } from '@kromatv/client/playback';
import {
  audioTracksOf,
  type EngineDecision,
  preferredAudioIndex,
  rescueRoute,
  restartBudget,
} from '@kromatv/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { setWebEnginePref, type WebEnginePref } from '#web/features/playback/engine-pref';
import { useFullscreenFrame } from '#web/features/playback/fullscreen-frame.component';
import { bindMediaEvents } from '#web/features/playback/media-events';
import { useEngineDecision } from '#web/features/playback/use-engine-decision.hook';
import { resumeFrom, useResumeAnchor } from '#web/features/playback/use-resume-anchor.hook';
import { useStallRecovery } from '#web/features/playback/use-stall-recovery.hook';
import { useStreamProbe } from '#web/features/playback/use-stream-probe.hook';
import { useTitleAsOpened } from '#web/features/playback/use-title-as-opened.hook';
import { useVideoTransport } from '#web/features/playback/use-video-transport.hook';
import { useWaitReason } from '#web/features/playback/use-wait-reason.hook';
import {
  attachMediaSource,
  type HeldStart,
  type VideoPlayback,
} from '#web/features/playback/video-engine';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export type { VideoPlayback } from '#web/features/playback/video-engine';

function modeOf(decision: EngineDecision): PlaybackMode {
  if (decision.kind === 'direct') {
    return 'direct';
  }
  return decision.aacMaster ? 'transcode' : 'remux';
}

/** Owns the `<video>` element: playback state, source decision (direct-play vs
 * HLS remux), fullscreen, and every transport action. Positions are absolute,
 * never relative to the HLS anchor. A `held` viewing waits for a `play()`. */
export function useVideoPlayback(latest: MovieView, held?: HeldStart): VideoPlayback {
  const item = useTitleAsOpened(latest);
  const webRuntime = useWebRuntime();
  const videoRef = useRef<HTMLVideoElement>(null);
  const frame = useFullscreenFrame();
  const barRef = useRef<HTMLDivElement>(null);

  const [playing, setPlaying] = useState(!held);
  const [ready, setReady] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(item.durationMs ? item.durationMs / 1000 : 0);
  const [bufEnd, setBufEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [fs, setFs] = useState(() => Boolean(document.fullscreenElement));
  const [useHls, setUseHls] = useState(false);
  const [audioIndex, setAudioIndex] = useState(() => {
    const tracks = audioTracksOf(item);
    return (tracks.find((t) => t.default) ?? tracks[0])?.index ?? 0;
  });
  const { client, user } = useAuth();
  const from = resumeFrom(held, user);
  const { anchor, setAnchor, bootAnchor } = useResumeAnchor(item, client, from);
  const wantPlay = useRef(!held);
  const [restarts] = useState(restartBudget);

  const audioTracks = audioTracksOf(item);

  const [audioPrefApplied, setAudioPrefApplied] = useState(false);
  if (!audioPrefApplied && user) {
    setAudioPrefApplied(true);
    const idx = preferredAudioIndex(audioTracks, user.audioLanguage);
    if (idx != null) {
      setAudioIndex(idx);
    }
  }

  const { decision, enginePref, nativeHls, nativeSource, setEnginePrefState, setForceHls } =
    useEngineDecision(item);
  const hlsRef = useRef<import('hls.js').default | null>(null);
  const shakaRef = useRef<import('#web/features/playback/video-engine').ShakaPlayerLike | null>(
    null,
  );

  const restartAt = useCallback((absSec: number) => setAnchor(Math.max(0, absSec)), [setAnchor]);
  const { baseSec, srcReady, serverDurSec, failure, refused, fail } = useStreamProbe({
    itemId: item.id,
    decision,
    anchor,
    audioIndex,
    booted: bootAnchor !== null,
    restartAt,
  });

  const itemDurationMs = item.durationMs ?? 0;
  const serverDurationMs = serverDurSec > 0 ? Math.round(serverDurSec * 1000) : 0;
  const knownDurationMs = itemDurationMs > 0 ? itemDurationMs : serverDurationMs;
  const [seenDurationMs, setSeenDurationMs] = useState(knownDurationMs);
  if (seenDurationMs !== knownDurationMs) {
    setSeenDurationMs(knownDurationMs);
    if (knownDurationMs > 0) {
      setDur(knownDurationMs / 1000);
    }
  }

  // Re-binds on anchor/audio change: those remount the <video> (keyed by
  // anchor+audio in the parent), so this must rebind to the fresh element.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- rebind on remount.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) {
      return undefined;
    }
    return bindMediaEvents(
      v,
      item,
      {
        setCur,
        setDur,
        setBufEnd,
        setPlaying: (on: boolean) => {
          wantPlay.current = on;
          setPlaying(on);
        },
        onPlaying: restarts.refill,
        setVolume,
        setMuted,
        setRate,
        setReady,
      },
      baseSec,
      knownDurationMs,
      wantPlay.current,
    );
  }, [item, anchor, audioIndex, baseSec, knownDurationMs, restarts]);

  const absNow = useCallback(() => baseSec + (videoRef.current?.currentTime ?? 0), [baseSec]);
  const routeFailures = useCallback(
    () =>
      rescueRoute(restarts, {
        restart: () => restartAt(absNow()),
        renew: (status) => refused(status, absNow()),
        broken: () => fail('broken'),
      }),
    [restarts, restartAt, absNow, refused, fail],
  );

  // The chosen audio is muxed into the stream URL, so a language change remounts
  // the element rather than switching renditions in place.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || bootAnchor === null || !srcReady) {
      return undefined;
    }
    // Shaka is the default MSE engine; hls.js only on the explicit `remux`
    // override. Safari keeps native HLS unless the user picks Shaka.
    return attachMediaSource(
      {
        v,
        item,
        decision,
        useNativeHls: nativeHls,
        useShaka: !nativeHls && enginePref !== 'remux',
        startSec: anchor,
        audioRel: audioIndex,
        hlsRef,
        shakaRef,
        setUseHls,
        setReady,
        ...routeFailures(),
      },
      webRuntime,
    );
  }, [
    webRuntime,
    item,
    decision,
    nativeHls,
    enginePref,
    anchor,
    audioIndex,
    bootAnchor,
    srcReady,
    routeFailures,
  ]);

  const stalled = useStallRecovery({
    videoRef,
    hlsRef,
    shakaRef,
    baseSec,
    active: ready && srcReady && playing,
    onRestart: restartAt,
  });

  const reason = useWaitReason({
    videoRef,
    intent: playing,
    attaching: bootAnchor === null || !srcReady,
    stuck: stalled,
    remount: `${anchor}:${audioIndex}`,
  });

  useEffect(() => {
    const onFs = () => setFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // A media error on the bare `<video src>` swaps to the HLS master anchored at
  // the position we died at.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- rebind on remount.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || decision.kind !== 'direct') {
      return undefined;
    }
    const onErr = () => {
      setAnchor(Math.max(0, Math.floor(v.currentTime)));
      setForceHls(true);
    };
    v.addEventListener('error', onErr);
    return () => v.removeEventListener('error', onErr);
  }, [decision.kind, item.id, anchor, audioIndex, setAnchor, setForceHls]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- item.id is an intentional trigger (not referenced in the effect); reset forceHls whenever the item changes, not on every render.
  useEffect(() => setForceHls(false), [item.id, setForceHls]);

  const transport = useVideoTransport({
    videoRef,
    frame,
    barRef,
    decisionKind: decision.kind,
    baseSec,
    anchor,
    knownDurationMs,
    dur,
    setAnchor,
  });

  // For HLS, re-anchors at the current position rather than hls.js's in-place
  // `audioTrack` swap, which can leave the new audio out of sync with the picture.
  const setAudio = useCallback(
    (index: number) => {
      if (index === audioIndex) {
        return;
      }
      setAudioIndex(index);
      if (decision.kind !== 'direct') {
        setAnchor(Math.max(0, Math.floor(absNow())));
      }
    },
    [audioIndex, decision.kind, absNow, setAnchor],
  );

  const setEnginePref = useCallback(
    (p: WebEnginePref) => {
      setWebEnginePref(p);
      setForceHls(false);
      setEnginePrefState(p);
      setAnchor(Math.max(0, Math.floor(absNow())));
    },
    [absNow, setAnchor, setForceHls, setEnginePrefState],
  );

  const healthy = failure === null;
  return {
    videoRef,
    barRef,
    enginePref,
    setEnginePref,
    playing: playing && healthy,
    waiting: healthy && reason !== null,
    waitReason: healthy ? reason : null,
    failure,
    mode: modeOf(decision),
    ready,
    cur,
    dur,
    bufEnd,
    volume,
    muted,
    rate,
    fs,
    useHls,
    nativeSource,
    audioTracks,
    audioIndex,
    setAudio,
    anchor,
    baseSec,
    aac: decision.kind === 'direct' ? false : Boolean(decision.aacMaster),
    hlsRef,
    shakaRef,
    ...transport,
  };
}
