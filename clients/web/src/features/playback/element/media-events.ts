import { reachableBufferEnd } from '@kromatv/core';
import { addMediaListeners } from '#web/features/playback/element/media-listeners';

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

export interface MediaBinding {
  setters: MediaEventSetters;
  baseSec: number;
  /** Preferred over the element's `duration`, which for a growing HLS EVENT
   * playlist is only the produced edge, not the whole movie. 0 = unknown. */
  knownDurationMs: number;
  /** Carries the viewer's own play/pause across a re-attach: with `false` the
   * first `canplay` does not start a film nobody asked to resume. */
  autoplay: boolean;
}

function isBlocked(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotAllowedError';
}

function reportDuration(v: HTMLVideoElement, binding: MediaBinding): void {
  const { setters, baseSec, knownDurationMs } = binding;
  if (knownDurationMs > 0) {
    setters.setDur(knownDurationMs / 1000);
  } else if (Number.isFinite(v.duration)) {
    setters.setDur(baseSec + v.duration);
  }
}

function reportBuffer(v: HTMLVideoElement, { setters, baseSec }: MediaBinding): void {
  const end = reachableBufferEnd(v.buffered, v.currentTime);
  setters.setBufEnd(end > 0 ? baseSec + end : 0);
}

// It stops asking once playback has started, so it never fights a real pause.
function autoplayGate(v: HTMLVideoElement, { setters, autoplay }: MediaBinding) {
  let started = false;
  return {
    onReady: () => {
      setters.setReady(true);
      if (started || !autoplay || !v.paused) {
        return;
      }
      v.play()?.catch((error: unknown) => isBlocked(error) && setters.setPlaying(false));
    },
    onStarted: () => {
      started = true;
      setters.setPlaying(true);
    },
  };
}

/**
 * Subscribes the media element's events to the state setters and drives a
 * resilient, ready-gated autoplay. Returns the unsubscribe cleanup.
 */
export function bindMediaEvents(v: HTMLVideoElement, binding: MediaBinding): () => void {
  const { setters, baseSec } = binding;
  const { onReady, onStarted } = autoplayGate(v, binding);
  const onTime = () => setters.setCur(baseSec + v.currentTime);
  const onProgress = () => reportBuffer(v, binding);

  // `timeupdate` fires about four times a second: until then the clock reads against the previous
  // anchor.
  onTime();
  return addMediaListeners(v, [
    ['timeupdate', onTime],
    ['durationchange', () => reportDuration(v, binding)],
    ['progress', onProgress],
    // The reachable end jumps when the playhead crosses a hole, with nothing downloading for
    // `progress` to fire.
    ['timeupdate', onProgress],
    ['play', onStarted],
    ['pause', () => setters.setPlaying(false)],
    ['playing', setters.onPlaying],
    [
      'volumechange',
      () => {
        setters.setVolume(v.volume);
        setters.setMuted(v.muted);
      },
    ],
    ['ratechange', () => setters.setRate(v.playbackRate)],
    ['loadedmetadata', onReady],
    ['loadeddata', onReady],
    ['canplay', onReady],
  ]);
}
