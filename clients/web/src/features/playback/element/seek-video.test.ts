// @vitest-environment jsdom
import { fakeVideo } from '@kromatv/core/test';
import { describe, expect, it, vi } from 'vitest';
import { type SeekPlace, seekVideo } from '#web/features/playback/element/seek-video';

function seek(absSec: number, over: Partial<SeekPlace> = {}) {
  const video = fakeVideo({ currentTime: 5 });
  video.setBuffered([[0, 60]]);
  const setAnchor = vi.fn();
  const route = seekVideo(video.el, absSec, {
    decisionKind: 'web-mse',
    baseSec: 100,
    isWhole: false,
    anchor: 100,
    knownDurationMs: 600_000,
    setAnchor,
    ...over,
  });
  return { route, setAnchor, at: video.get('currentTime') };
}

describe('seekVideo', () => {
  it('moves a file in place, inside the title', () => {
    expect(seek(300, { decisionKind: 'direct' })).toMatchObject({ route: 'inPlace', at: 300 });
    expect(seek(-3, { decisionKind: 'direct' }).at).toBe(0);
    expect(seek(9999, { decisionKind: 'direct' }).at).toBe(599);
  });

  it('takes any second of a title whose length is unknown', () => {
    expect(seek(9999, { decisionKind: 'direct', knownDurationMs: 0 }).at).toBe(9999);
  });

  it('moves a stream on its own clock inside what it has', () => {
    const { route, at, setAnchor } = seek(130);

    expect({ route, at }).toEqual({ route: 'inPlace', at: 30 });
    expect(setAnchor).not.toHaveBeenCalled();
  });

  it('moves a stream to its very start', () => {
    expect(seek(100)).toMatchObject({ route: 'inPlace', at: 0 });
  });

  it('asks for the stream again from a second it does not have', () => {
    const { route, at, setAnchor } = seek(400);

    expect({ route, at }).toEqual({ route: 'reanchor', at: 5 });
    expect(setAnchor).toHaveBeenCalledWith(400);
  });

  it('moves a stream that has the whole film anywhere after its start', () => {
    const { route, at, setAnchor } = seek(400, { isWhole: true });

    expect({ route, at }).toEqual({ route: 'inPlace', at: 300 });
    expect(setAnchor).not.toHaveBeenCalled();
  });

  it('asks again for a second before the start of a stream that has the whole film', () => {
    const { route, setAnchor } = seek(40, { isWhole: true });

    expect(route).toBe('reanchor');
    expect(setAnchor).toHaveBeenCalledWith(40);
  });

  it('says a stream already asked for from there moved in place', () => {
    expect(seek(20, { anchor: 20 }).route).toBe('inPlace');
  });
});
