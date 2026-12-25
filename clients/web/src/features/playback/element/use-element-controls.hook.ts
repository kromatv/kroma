import { type RefObject, useCallback } from 'react';
import type { VideoPlayback } from '#web/features/playback/engine/video-engine';

export type ElementControls = Pick<
  VideoPlayback,
  'togglePlay' | 'play' | 'pause' | 'setVol' | 'toggleMute' | 'applyRate'
>;

function playVideo(v: HTMLVideoElement): void {
  v.play()?.catch(() => undefined);
}

function pauseVideo(v: HTMLVideoElement): void {
  v.pause();
}

function flipPlay(v: HTMLVideoElement): void {
  if (v.paused) {
    playVideo(v);
  } else {
    v.pause();
  }
}

function flipMute(v: HTMLVideoElement): void {
  v.muted = !v.muted;
}

function setVideoVolume(v: HTMLVideoElement, volume: number): void {
  v.volume = Math.max(0, Math.min(1, volume));
  v.muted = v.volume === 0;
}

// The default is what an engine or a `load()` puts the speed back to.
function setVideoRate(v: HTMLVideoElement, rate: number): void {
  v.defaultPlaybackRate = rate;
  v.playbackRate = rate;
}

/** What the chrome asks of the `<video>` in `videoRef`, and nothing at all while
 * there is none. A refusal to play is the browser's to make. */
export function useElementControls(videoRef: RefObject<HTMLVideoElement | null>): ElementControls {
  const withVideo = useCallback(
    (act: (v: HTMLVideoElement) => void) => {
      if (videoRef.current) {
        act(videoRef.current);
      }
    },
    [videoRef],
  );
  return {
    play: () => withVideo(playVideo),
    pause: () => withVideo(pauseVideo),
    togglePlay: () => withVideo(flipPlay),
    toggleMute: () => withVideo(flipMute),
    setVol: (volume) => withVideo((v) => setVideoVolume(v, volume)),
    applyRate: useCallback((rate) => withVideo((v) => setVideoRate(v, rate)), [withVideo]),
  };
}
