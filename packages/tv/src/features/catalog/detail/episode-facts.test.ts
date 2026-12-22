import { describe, expect, it } from 'vitest';
import { percentUnderWay, remainingMs } from '#tv/features/catalog/detail/episode-facts';
import { mediaItem } from '#tv/shared/media.fixtures';

const PILOT = mediaItem({ id: 'e1', durationMs: 100_000 });

describe('how far into an episode the viewer is', () => {
  it('is its share watched while it is under way', () => {
    expect(percentUnderWay({ watched: false, progress: 40 })).toBe(40);
  });

  it('is nothing for an episode never started, or watched to its end', () => {
    expect(percentUnderWay({ watched: false, progress: null })).toBeNull();
    expect(percentUnderWay({ watched: true, progress: 40 })).toBeNull();
  });
});

describe('how long is left of an episode', () => {
  it('is what the viewer has not seen of it', () => {
    expect(remainingMs(PILOT, { watched: false, progress: 40 })).toBe(60_000);
  });

  it('is all of it for one that plays from its start', () => {
    expect(remainingMs(PILOT, { watched: false, progress: null })).toBe(100_000);
    expect(remainingMs(PILOT, { watched: true, progress: 40 })).toBe(100_000);
  });
});
