import { useCallback } from 'react';
import { type SeekPlace, seekVideo } from '#web/features/playback/element/seek-video';
import { toggleFullscreen } from '#web/features/playback/element/toggle-fullscreen';
import {
  type ElementControls,
  useElementControls,
} from '#web/features/playback/element/use-element-controls.hook';
import type { VideoPlayback } from '#web/features/playback/engine/video-engine';

export interface VideoTransportOptions extends SeekPlace {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  frame: React.RefObject<HTMLDivElement | null> | null;
}

export type VideoTransport = ElementControls &
  Pick<VideoPlayback, 'skip' | 'seekTo' | 'getPosition' | 'toggleFullscreen'>;

/** Every action the player chrome can take on the element. Positions crossing
 * this boundary are absolute; the anchored HLS clock is converted against
 * `baseSec`. */
export function useVideoTransport(options: VideoTransportOptions): VideoTransport {
  const { videoRef, frame, decisionKind, baseSec, anchor, knownDurationMs, setAnchor } = options;
  const controls = useElementControls(videoRef);

  const seekTo = useCallback(
    (absSec: number) => {
      const v = videoRef.current;
      return v
        ? seekVideo(v, absSec, { decisionKind, baseSec, anchor, knownDurationMs, setAnchor })
        : 'none';
    },
    [decisionKind, baseSec, anchor, knownDurationMs, videoRef, setAnchor],
  );

  const getPosition = useCallback(
    () => baseSec + (videoRef.current?.currentTime ?? 0),
    [baseSec, videoRef],
  );

  const skip = useCallback(
    (delta: number) => {
      seekTo(getPosition() + delta);
    },
    [seekTo, getPosition],
  );

  return {
    ...controls,
    skip,
    seekTo,
    getPosition,
    toggleFullscreen: () => toggleFullscreen(frame?.current, videoRef.current),
  };
}
