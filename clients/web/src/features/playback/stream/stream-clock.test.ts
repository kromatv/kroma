import { describe, expect, it } from 'vitest';
import { streamClock } from '#web/features/playback/stream/stream-clock';

describe('streamClock', () => {
  it('starts where the server cut the stream, not where it was asked for', () => {
    const headers = new Headers({ 'X-Hls-Start': '38.4', 'X-Media-Duration': '5400' });

    expect(streamClock(headers, 40)).toMatchObject({ baseSec: 38.4, durationSec: 5400 });
  });

  it('starts at the anchor when the server does not say', () => {
    expect(streamClock(new Headers(), 40)).toMatchObject({ baseSec: 40, durationSec: null });
  });

  it('takes a start of zero as an answer and a length of zero as none', () => {
    const headers = new Headers({ 'X-Hls-Start': '0', 'X-Media-Duration': '0' });

    expect(streamClock(headers, 40)).toMatchObject({ baseSec: 0, durationSec: null });
  });

  it('knows a stream that has the whole film', () => {
    expect(streamClock(new Headers({ 'X-Hls-Whole': '1' }), 40).isWhole).toBe(true);
    expect(streamClock(new Headers(), 40).isWhole).toBe(false);
  });

  it('believes a clip a few seconds long', () => {
    expect(streamClock(new Headers({ 'X-Media-Duration': '3' }), 0).durationSec).toBe(3);
  });

  it('ignores a header that is no number', () => {
    const headers = new Headers({ 'X-Hls-Start': 'soon', 'X-Media-Duration': 'long' });

    expect(streamClock(headers, 40)).toMatchObject({ baseSec: 40, durationSec: null });
  });
});
