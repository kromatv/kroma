import { type PlayerController, type PlayerStats, useT } from '@kromatv/ui';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { useFullscreenFrame } from '#web/features/playback/fullscreen-frame.component';
import { failureCopy } from '#web/features/playback/player-choices';
import { useClipState } from '#web/features/playback/clip/use-clip-state.hook';
import { useElementControls } from '#web/features/playback/element/use-element-controls.hook';
import { usePictureInPicture } from '#web/features/playback/element/use-picture-in-picture.hook';
import { useScrubPreview } from '#web/features/playback/use-scrub-preview.hook';

export interface ClipController {
  controller: PlayerController;
  videoRef: RefObject<HTMLVideoElement | null>;
}

const ONE_SOUND = {
  audioTracks: [],
  audioIndex: 0,
  setAudio: () => undefined,
  subtitles: [],
  subtitleIndex: null,
  setSubtitle: () => undefined,
  audioFilter: 'off',
  setAudioFilter: () => undefined,
  audioFilterSupported: false,
} as const satisfies Partial<PlayerController>;

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

function clipStats(v: HTMLVideoElement | null): PlayerStats {
  return v && v.videoWidth > 0 ? { resolution: `${v.videoWidth}×${v.videoHeight}` } : {};
}

function useFullscreen() {
  const frame = useFullscreenFrame();
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const read = () => setFullscreen(document.fullscreenElement != null);
    document.addEventListener('fullscreenchange', read);
    return () => document.removeEventListener('fullscreenchange', read);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void frame?.current?.requestFullscreen().catch(() => undefined);
    }
  };
  return { fullscreen, toggleFullscreen };
}

function useClipControls(videoRef: RefObject<HTMLVideoElement | null>) {
  const { togglePlay, toggleMute, applyRate } = useElementControls(videoRef);
  const seekTo = useCallback(
    (sec: number) => {
      const v = videoRef.current;
      if (v) {
        v.currentTime = clamp(sec, Number.isFinite(v.duration) ? v.duration : sec);
      }
    },
    [videoRef],
  );
  const setVolume = (volume: number) => {
    const v = videoRef.current;
    if (!v) {
      return;
    }
    v.volume = clamp(volume, 1);
    if (volume > 0) {
      v.muted = false;
    }
  };
  const skip = (delta: number) => seekTo((videoRef.current?.currentTime ?? 0) + delta);
  return { togglePlay, toggleMute, setRate: applyRate, seekTo, setVolume, skip };
}

/** The shared player's controller over one plain `<video>` playing `src`, a
 * short clip such as a trailer: one picture, one sound, nothing to resume and no
 * session to report. `src` null holds the chrome in its loading state. */
export function useClipController(src: string | null): ClipController {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const { failed, waiting, ...state } = useClipState(videoRef, src);
  const controls = useClipControls(videoRef);
  const scrub = useScrubPreview(controls.seekTo);
  const pip = usePictureInPicture(videoRef, src);
  const fullscreen = useFullscreen();

  const controller: PlayerController = {
    ...ONE_SOUND,
    ...state,
    ...controls,
    ...scrub,
    ...fullscreen,
    ...failureCopy(t, failed ? 'broken' : null),
    waiting: src === null || waiting,
    waitReason: state.ready ? 'buffering' : 'loading',
    surface: 'video',
    qualities: [{ id: 'auto', label: t('player.qualityAuto') }],
    qualityId: 'auto',
    setQuality: () => undefined,
    pipActive: pip.active,
    togglePip: pip.toggle,
    getStats: () => clipStats(videoRef.current),
  };

  return { controller, videoRef };
}
