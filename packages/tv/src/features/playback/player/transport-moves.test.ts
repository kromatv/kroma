import { describe, expect, it } from 'vitest';
import {
  CLIP_LENGTH_SEC,
  fakeClipBackend,
} from '#tv/features/playback/player/clip-backend.fixture';
import { seekTarget, togglePaused } from '#tv/features/playback/player/transport-moves';
import { fakeListeners } from '#tv/shared/playback/engine.fixture';

const clip = () =>
  fakeClipBackend().backend.createClipEngine({
    url: '/trailer.mp4',
    video: null,
    listeners: fakeListeners(),
  });

describe('togglePaused', () => {
  it('plays a paused engine and pauses a playing one', () => {
    const engine = clip();

    togglePaused(engine);
    expect(engine?.playing).toBe(true);
    togglePaused(engine);

    expect(engine?.playing).toBe(false);
  });

  it('does nothing where there is no engine', () => {
    expect(() => togglePaused(null)).not.toThrow();
  });
});

describe('seekTarget', () => {
  it.each([
    { where: 'inside the stream', sec: 30, target: 30 },
    { where: 'at the last place it may land', sec: 119.5, target: 119.5 },
    { where: 'just short of the end when asked past it', sec: 500, target: 119.5 },
    { where: 'at the start when asked before it', sec: -3, target: 0 },
    { where: 'at the start of a stream shorter than the margin', sec: 10, target: 0, total: 0.25 },
    { where: 'anywhere while the length is unknown', sec: 500, target: 500, total: 0 },
    { where: 'at the start while the length is unknown', sec: -3, target: 0, total: 0 },
  ])('lands $where', ({ total = CLIP_LENGTH_SEC, sec, target }) => {
    expect(seekTarget(total, sec)).toBe(target);
  });
});
