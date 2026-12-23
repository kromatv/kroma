import type { PlayerController } from '@kromatv/ui';

const nothing = () => undefined;

const STILL: PlayerController = {
  cur: 0,
  dur: 100,
  bufEnd: null,
  seekPreview: null,
  playing: false,
  waiting: false,
  ready: true,
  error: null,
  endedNonce: 0,
  surface: 'video',
  togglePlay: nothing,
  seekTo: nothing,
  skip: nothing,
  scrubPreview: nothing,
  scrubCommit: nothing,
  volume: 1,
  muted: false,
  setVolume: nothing,
  toggleMute: nothing,
  rate: 1,
  setRate: nothing,
  audioTracks: [],
  audioIndex: 0,
  setAudio: nothing,
  subtitles: [],
  subtitleIndex: null,
  setSubtitle: nothing,
  qualities: [],
  qualityId: 'auto',
  setQuality: nothing,
  audioFilter: 'off',
  setAudioFilter: nothing,
  audioFilterSupported: false,
  pipActive: false,
  togglePip: nothing,
  fullscreen: false,
  toggleFullscreen: nothing,
  getStats: () => ({}),
};

/** A player that stands still, for a test that says what matters of it. */
export const stillPlayer = (over: Partial<PlayerController> = {}): PlayerController => ({
  ...STILL,
  ...over,
});
