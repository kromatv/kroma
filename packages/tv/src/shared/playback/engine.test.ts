import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import { describe, expect, it, vi } from 'vitest';
import { avplayAvailable, getAvplay, renditionFor } from './engine';

describe('getAvplay / avplayAvailable', () => {
  it('is null / false in a plain browser (no webapis)', () => {
    expect(getAvplay()).toBeNull();
    expect(avplayAvailable()).toBe(false);
  });

  it('returns the native API when webapis.avplay is present', () => {
    const api = { play: () => {} };
    vi.stubGlobal('webapis', { avplay: api });
    expect(getAvplay()).toBe(api);
    expect(avplayAvailable()).toBe(true);
  });
});

const track = (index: number, language: string, isDefault = false): AudioTrack => ({
  index,
  codec: 'eac3',
  channels: 6,
  language,
  title: null,
  default: isDefault,
});

const withTracks = (tracks: AudioTrack[]): MediaItem =>
  ({ audio: tracks[0] ?? null, audioTracks: tracks }) as unknown as MediaItem;

describe('renditionFor', () => {
  it('resolves the asked-for track from its identity, not its position', () => {
    const item = withTracks([track(1, 'en'), track(3, 'fr'), track(7, 'de')]);
    expect(renditionFor(item, 3)).toBe(3);
    expect(renditionFor(item, 7)).toBe(7);
  });

  it('falls back to the default track when the stored index is gone', () => {
    const item = withTracks([track(1, 'en'), track(3, 'fr', true), track(7, 'de')]);
    expect(renditionFor(item, 99)).toBe(3);
  });

  it('falls back to the first track when nothing is marked default', () => {
    const item = withTracks([track(4, 'en'), track(9, 'fr')]);
    expect(renditionFor(item, 99)).toBe(4);
  });

  it('is the first rendition for an item with no audio at all', () => {
    expect(renditionFor(withTracks([]), 0)).toBe(0);
  });
});
