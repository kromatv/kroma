import { type EngineDecision, isPlayableAt } from '@kromatv/core';
import { useCallback, useRef, useState } from 'react';
import type { SeekRoute, VideoPlayback } from '#web/features/playback/video-engine';

export interface VideoTransportOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  frame: React.RefObject<HTMLDivElement | null> | null;
  barRef: React.RefObject<HTMLDivElement | null>;
  decisionKind: EngineDecision['kind'];
  baseSec: number;
  anchor: number;
  knownDurationMs: number;
  dur: number;
  setAnchor: (sec: number) => void;
}

export type VideoTransport = Pick<
  VideoPlayback,
  | 'scrubbing'
  | 'setScrubbing'
  | 'scrubPreview'
  | 'scrubToClientX'
  | 'commitScrub'
  | 'hover'
  | 'setHover'
  | 'togglePlay'
  | 'play'
  | 'pause'
  | 'skip'
  | 'seekTo'
  | 'getPosition'
  | 'setVol'
  | 'toggleMute'
  | 'applyRate'
  | 'toggleFullscreen'
  | 'seekToClientX'
  | 'onBarMove'
>;

type SeekPlace = Pick<
  VideoTransportOptions,
  'decisionKind' | 'baseSec' | 'anchor' | 'knownDurationMs' | 'setAnchor'
>;

function playVideo(v: HTMLVideoElement | null): void {
  const p = v?.play();
  if (typeof p?.then === 'function') {
    p.catch(() => undefined);
  }
}

function pauseVideo(v: HTMLVideoElement | null): void {
  v?.pause();
}

// A target inside the anchored stream's produced range is a native seek;
// otherwise it re-anchors, remounting the <video> with a fresh remux.
function seekVideo(v: HTMLVideoElement, absSec: number, place: SeekPlace): SeekRoute {
  const { decisionKind, baseSec, anchor, knownDurationMs, setAnchor } = place;
  const total = knownDurationMs ? knownDurationMs / 1000 : 0;
  const target = Math.max(0, total ? Math.min(total - 1, absSec) : absSec);
  if (decisionKind === 'direct') {
    v.currentTime = target;
    return 'inPlace';
  }
  const rel = target - baseSec;
  if (isPlayableAt(v.buffered, rel)) {
    v.currentTime = Math.max(0, rel);
    return 'inPlace';
  }
  setAnchor(target);
  return target === anchor ? 'inPlace' : 'reanchor';
}

/** Every action the player chrome can take on the element, plus the scrub-bar
 * state that only those actions read. Positions crossing this boundary are
 * absolute; the anchored HLS clock is converted against `baseSec`. */
export function useVideoTransport(opts: VideoTransportOptions): VideoTransport {
  const {
    videoRef,
    frame,
    barRef,
    decisionKind,
    baseSec,
    anchor,
    knownDurationMs,
    dur,
    setAnchor,
  } = opts;

  const [hover, setHover] = useState<{ x: number; t: number; w: number } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [previewSec, setPreviewSec] = useState<number | null>(null);
  const scrubPreviewRef = useRef<number | null>(null);
  const setScrubPreview = useCallback((value: number | null) => {
    scrubPreviewRef.current = value;
    setPreviewSec(value);
  }, []);

  const play = useCallback(() => playVideo(videoRef.current), [videoRef]);
  const pause = useCallback(() => pauseVideo(videoRef.current), [videoRef]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) {
      return;
    }
    if (v.paused) {
      play();
    } else {
      pause();
    }
  }, [videoRef, play, pause]);

  const seekTo = useCallback(
    (absSec: number): SeekRoute => {
      const v = videoRef.current;
      if (!v) {
        return 'none';
      }
      return seekVideo(v, absSec, { decisionKind, baseSec, anchor, knownDurationMs, setAnchor });
    },
    [decisionKind, baseSec, anchor, knownDurationMs, videoRef, setAnchor],
  );

  const getPosition = useCallback(
    () => baseSec + (videoRef.current?.currentTime ?? 0),
    [baseSec, videoRef],
  );

  const skip = useCallback(
    (delta: number) => {
      if (!videoRef.current) {
        return;
      }
      seekTo(getPosition() + delta);
    },
    [seekTo, getPosition, videoRef],
  );

  const clientXToSec = useCallback(
    (clientX: number): number | null => {
      const v = videoRef.current;
      const bar = barRef.current;
      if (!v || !bar) {
        return null;
      }
      let total: number;
      if (knownDurationMs) {
        total = knownDurationMs / 1000;
      } else if (Number.isFinite(v.duration)) {
        total = v.duration;
      } else {
        total = 0;
      }
      if (!total) {
        return null;
      }
      const rect = bar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return pct * total;
    },
    [knownDurationMs, videoRef, barRef],
  );

  const scrubToClientX = useCallback(
    (clientX: number) => {
      const s = clientXToSec(clientX);
      if (s != null) {
        setScrubPreview(s);
      }
    },
    [clientXToSec, setScrubPreview],
  );
  const commitScrub = useCallback(() => {
    const s = scrubPreviewRef.current;
    setScrubPreview(null);
    if (s != null) {
      seekTo(s);
    }
  }, [seekTo, setScrubPreview]);
  const seekToClientX = useCallback(
    (clientX: number) => {
      const s = clientXToSec(clientX);
      if (s != null) {
        seekTo(s);
      }
    },
    [clientXToSec, seekTo],
  );

  const onBarMove = useCallback(
    (e: React.PointerEvent) => {
      const bar = barRef.current;
      if (!bar || !dur) {
        return;
      }
      const rect = bar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      setHover({ x: pct * rect.width, t: pct * dur, w: rect.width });
      if (scrubbing) {
        setScrubPreview(pct * dur);
      }
    },
    [dur, scrubbing, barRef, setScrubPreview],
  );

  const setVol = useCallback(
    (val: number) => {
      const v = videoRef.current;
      if (!v) {
        return;
      }
      v.volume = Math.max(0, Math.min(1, val));
      v.muted = v.volume === 0;
    },
    [videoRef],
  );

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) {
      return;
    }
    v.muted = !v.muted;
  }, [videoRef]);

  const applyRate = useCallback(
    (r: number) => {
      const v = videoRef.current;
      if (v) {
        v.playbackRate = r;
      }
    },
    [videoRef],
  );

  const toggleFullscreen = () => {
    const el = frame?.current;
    if (!el) {
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (document.fullscreenEnabled && typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen();
      return;
    }
    // iPhone Safari has no element fullscreen API → the video's native one.
    const v = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (typeof v?.webkitEnterFullscreen === 'function') {
      v.webkitEnterFullscreen();
    }
  };

  return {
    hover,
    setHover,
    scrubbing,
    setScrubbing,
    scrubPreview: previewSec,
    scrubToClientX,
    commitScrub,
    togglePlay,
    play,
    pause,
    skip,
    seekTo,
    getPosition,
    setVol,
    toggleMute,
    applyRate,
    toggleFullscreen,
    seekToClientX,
    onBarMove,
  };
}
