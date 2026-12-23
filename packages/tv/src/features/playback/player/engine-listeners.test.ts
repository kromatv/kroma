import { describe, expect, it, vi } from 'vitest';
import { engineListeners } from './engine-listeners';

function hearing({ started = false } = {}) {
  const set = {
    setError: vi.fn(),
    setReady: vi.fn(),
    setPlaying: vi.fn(),
    setWaiting: vi.fn(),
    setCur: vi.fn(),
    setDur: vi.fn(),
    setBufEnd: vi.fn(),
    setDecodedAspect: vi.fn(),
    setAudioFilterSupported: vi.fn(),
    setRateSupported: vi.fn(),
    setLoadBeat: vi.fn(),
    setEndedNonce: vi.fn(),
    setSurfaceNonce: vi.fn(),
  };
  const run = { startSec: 100, startedRef: { current: started }, play: vi.fn(), giveUp: vi.fn() };
  return { set, run, on: engineListeners(set, run) };
}

describe('engineListeners', () => {
  it('keeps the start on the bar until the engine is two seconds from it', () => {
    const { set, on } = hearing();

    on.onTime(0);
    on.onTime(97.9);
    on.onTime(98);

    expect(set.setCur.mock.calls).toEqual([[98]]);
  });

  it('believes any second once the film has played', () => {
    const { set, on } = hearing({ started: true });

    on.onTime(3);

    expect(set.setCur).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('takes a length, however short, and never a length of zero', () => {
    const { set, on } = hearing();

    on.onDuration(0);
    on.onDuration(0.5);

    expect(set.setDur.mock.calls).toEqual([[0.5]]);
  });

  it('plays when the engine is ready and has not played yet', () => {
    const { set, run, on } = hearing();

    on.onReady();

    expect(run.play).toHaveBeenCalledTimes(1);
    expect(set.setReady).toHaveBeenCalledExactlyOnceWith(true);
    expect(set.setError).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('leaves a film that has played as it is when the engine is ready again', () => {
    const { run, on } = hearing();

    on.onPlay();
    on.onReady();

    expect(run.startedRef.current).toBe(true);
    expect(run.play).not.toHaveBeenCalled();
  });

  it('moves the beat of a load each time the engine waits', () => {
    const { set, on } = hearing();

    on.onWaiting();

    expect(set.setWaiting).toHaveBeenCalledExactlyOnceWith(true);
    expect(set.setLoadBeat.mock.calls[0]?.[0](4)).toBe(5);
  });

  it.each([
    [1.78, 1.78],
    [0.5, 0.5],
    [0, undefined],
    [Number.POSITIVE_INFINITY, undefined],
  ])('reads a picture of shape %s as %s', (aspect, kept) => {
    const { set, on } = hearing();

    on.onAspect?.(aspect);

    expect(set.setDecodedAspect).toHaveBeenCalledExactlyOnceWith(kept);
  });

  it('hands a failure to whoever can still save the title', () => {
    const { run, on } = hearing();

    on.onError();

    expect(run.giveUp).toHaveBeenCalledTimes(1);
  });
});
