// The `<video>` element event wiring; `useVideoPlayback` owns the React
// state/effects that drive these helpers.

import { reachableBufferEnd } from '@kromatv/core';
import type { MovieView } from '#web/shared/lib/connection/api';

export interface MediaEventSetters {
  setCur: (n: number) => void;
  setDur: (n: number) => void;
  setBufEnd: (n: number) => void;
  setPlaying: (b: boolean) => void;
  onPlaying: () => void;
  setVolume: (n: number) => void;
  setMuted: (b: boolean) => void;
  setRate: (n: number) => void;
  setReady: (b: boolean) => void;
}

/**
 * Subscribes the media element's events to the state setters and drives a
 * resilient, ready-gated autoplay. Returns the unsubscribe cleanup.
 *
 * Every binding is fresh, so `autoplay` is what carries the viewer's own
 * play/pause across a re-attach: pass `false` and the first `canplay` is not
 * taken as a reason to start a film nobody asked to resume.
 */
export function bindMediaEvents(
  v: HTMLVideoElement,
  item: MovieView,
  setters: MediaEventSetters,
  baseSec = 0,
  // Preferred over the element's `duration`, which for a growing HLS EVENT
  // playlist is only the produced edge, not the whole movie. 0 = unknown.
  knownDurationMs = 0,
  autoplay = true,
): () => void {
  const {
    setCur,
    setDur,
    setBufEnd,
    setPlaying,
    onPlaying,
    setVolume,
    setMuted,
    setRate,
    setReady,
  } = setters;
  const durMs = knownDurationMs > 0 ? knownDurationMs : (item.durationMs ?? 0);
  const onTime = () => setCur(baseSec + v.currentTime);
  const onDur = () => {
    const total = durMs ? durMs / 1000 : 0;
    if (total > 0) {
      setDur(total);
    } else if (Number.isFinite(v.duration)) {
      setDur(baseSec + v.duration);
    }
  };
  const onProg = () => {
    const end = reachableBufferEnd(v.buffered, v.currentTime);
    setBufEnd(end > 0 ? baseSec + end : 0);
  };
  const onPause = () => setPlaying(false);
  const onVol = () => {
    setVolume(v.volume);
    setMuted(v.muted);
  };
  const onRate = () => setRate(v.playbackRate);

  // Stop retrying once playback actually starts, so we never fight a real user pause.
  let started = false;
  const onReady = () => {
    setReady(true);
    if (started || !autoplay || !v.paused) {
      return;
    }
    v.play()?.catch((e: unknown) => {
      if (e instanceof DOMException && e.name === 'NotAllowedError') {
        setPlaying(false);
      }
    });
  };
  const onStarted = () => {
    started = true;
    setPlaying(true);
  };

  // `timeupdate` fires about four times a second, so waiting for one would
  // report the clock against the anchor the PREVIOUS binding had.
  onTime();
  v.addEventListener('timeupdate', onTime);
  v.addEventListener('durationchange', onDur);
  v.addEventListener('progress', onProg);
  // Also on `timeupdate`: the reachable end jumps when the playhead crosses a
  // hole, and nothing is downloading at that moment for `progress` to fire.
  v.addEventListener('timeupdate', onProg);
  v.addEventListener('play', onStarted);
  v.addEventListener('pause', onPause);
  v.addEventListener('playing', onPlaying);
  v.addEventListener('volumechange', onVol);
  v.addEventListener('ratechange', onRate);
  v.addEventListener('loadedmetadata', onReady);
  v.addEventListener('loadeddata', onReady);
  v.addEventListener('canplay', onReady);
  return () => {
    v.removeEventListener('timeupdate', onTime);
    v.removeEventListener('durationchange', onDur);
    v.removeEventListener('progress', onProg);
    v.removeEventListener('timeupdate', onProg);
    v.removeEventListener('play', onStarted);
    v.removeEventListener('pause', onPause);
    v.removeEventListener('playing', onPlaying);
    v.removeEventListener('volumechange', onVol);
    v.removeEventListener('ratechange', onRate);
    v.removeEventListener('loadedmetadata', onReady);
    v.removeEventListener('loadeddata', onReady);
    v.removeEventListener('canplay', onReady);
  };
}
