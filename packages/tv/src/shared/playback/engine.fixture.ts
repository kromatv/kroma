import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import { vi } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import type { EngineListeners } from '#tv/shared/playback/engine';

const ENGLISH: AudioTrack = {
  index: 0,
  codec: 'eac3',
  channels: 2,
  language: 'eng',
  title: 'English',
  default: false,
};

const FRENCH: AudioTrack = {
  index: 1,
  codec: 'eac3',
  channels: 2,
  language: 'fra',
  title: 'Français',
  default: true,
};

export function bilingual(item: MediaItem): MediaItem {
  return { ...item, audioTracks: [ENGLISH, FRENCH] };
}

export function fakeListeners(): EngineListeners {
  return {
    onTime: vi.fn(),
    onDuration: vi.fn(),
    onBuffered: vi.fn(),
    onPlay: vi.fn(),
    onPause: vi.fn(),
    onWaiting: vi.fn(),
    onPlaying: vi.fn(),
    onEnded: vi.fn(),
    onError: vi.fn(),
    onReady: vi.fn(),
    onAspect: vi.fn(),
    onSurfaceChange: vi.fn(),
    onAudioFilterUnavailable: vi.fn(),
  };
}

/** A movie as the catalogue sends it: an AVI the native players do not open, so
 * it plays through the server's master. */
export function movie(id: string): MediaItem {
  return mediaItem({ id, title: 'Clock', container: 'avi', durationMs: 360_000 });
}
