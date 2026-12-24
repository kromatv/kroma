import type { AudioTrack } from '@kromatv/client/media';
import type { Language } from '@kromatv/ui/intl';
import type { EngineLiveStats } from '#web/features/playback/stats/engine-stats';
import type { MovieView } from '#web/shared/lib/connection/api';

export interface WebStatsInput extends Language {
  v: HTMLVideoElement | null;
  item: MovieView;
  cur: number;
  dur: number;
  bufEnd: number;
  useHls: boolean;
  aac: boolean;
  anchor: number;
  baseSec: number;
  audioTracks: AudioTrack[];
  audioIndex: number;
  fps?: number;
  engine?: EngineLiveStats | null;
  bytes: number;
}

type FrameCounts = Pick<VideoPlaybackQuality, 'droppedVideoFrames' | 'totalVideoFrames'>;

/** What the panel reads of a `<video>`. An old television's has no frame counts. */
export interface ElementFacts extends Pick<
  HTMLVideoElement,
  | 'videoWidth'
  | 'videoHeight'
  | 'clientWidth'
  | 'clientHeight'
  | 'currentTime'
  | 'playbackRate'
  | 'volume'
  | 'muted'
  | 'readyState'
  | 'networkState'
> {
  getVideoPlaybackQuality?: () => FrameCounts;
}

/** The facts of an element that was never opened, for a player without one. */
export const NO_ELEMENT: ElementFacts = {
  videoWidth: 0,
  videoHeight: 0,
  clientWidth: 0,
  clientHeight: 0,
  currentTime: 0,
  playbackRate: 1,
  volume: 1,
  muted: false,
  readyState: 0,
  networkState: 0,
};

export function frameCounts(v: ElementFacts): FrameCounts {
  return v.getVideoPlaybackQuality?.() ?? { droppedVideoFrames: 0, totalVideoFrames: 0 };
}
