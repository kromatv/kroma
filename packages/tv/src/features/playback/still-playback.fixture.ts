import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';
import { StubEngine } from '#tv/shared/playback/stub-engine.fixture';

const nothing = () => undefined;

const STILL: Omit<Playback, 'videoRef' | 'engineRef' | 'objectRef'> = {
  surface: 'video',
  enginePref: 'auto',
  setEngine: nothing,
  pictureQuality: 'auto',
  setPictureQuality: nothing,
  setPlaneRect: nothing,
  setAudioFilter: nothing,
  audioFilterSupported: false,
  rateSupported: true,
  verdict: null,
  error: null,
  terminated: null,
  ready: true,
  playing: false,
  waiting: false,
  cur: 12,
  dur: 100,
  bufEnd: 20,
  resumedAt: null,
  aspect: undefined,
  audioTracks: [],
  audioIndex: 0,
  setAudio: nothing,
  togglePlay: nothing,
  skip: nothing,
  seekTo: nothing,
  getPosition: () => 12,
  scrubPreview: nothing,
  scrubCommit: nothing,
  seekPreview: null,
  endedNonce: 0,
  seekNonce: 0,
  surfaceNonce: 0,
};

/** The playback of a title that stands still at its twelfth second. */
export const stillPlayback = (over: Partial<Playback> = {}): Playback => ({
  videoRef: { current: null },
  engineRef: { current: new StubEngine() },
  objectRef: { current: null },
  ...STILL,
  ...over,
});
