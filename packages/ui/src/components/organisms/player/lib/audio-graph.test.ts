// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioFilterMode } from '../types';
import { type fakeContext, stubAudio } from './audio.fixture';
import { buildGraph, routeGraph } from './audio-graph';

function played(mode: AudioFilterMode, boost = 1) {
  const audio = stubAudio();
  const ctx = new AudioContext();
  const source = ctx.createMediaElementSource(document.createElement('video'));
  routeGraph(buildGraph(ctx, source), { mode, boost }, ctx.destination);
  return audio;
}

afterEach(() => vi.unstubAllGlobals());

const compression = ({ comp }: ReturnType<typeof fakeContext>) =>
  [comp.threshold, comp.knee, comp.ratio, comp.attack, comp.release].map(({ value }) => value);

describe('the graph behind the video', () => {
  it('chains the compressor, its make-up gain and the boost', () => {
    const { comp, gain, boost } = played('standard');

    expect(comp.connect).toHaveBeenCalledWith(gain);
    expect(gain.connect).toHaveBeenCalledWith(boost);
  });

  it('goes straight to the boost with the mode off', () => {
    const { source, boost, ctx } = played('off');

    expect(source.connect).toHaveBeenLastCalledWith(boost);
    expect(boost.connect).toHaveBeenLastCalledWith(ctx.destination);
  });

  it('limits a level past 100%, whatever the mode', () => {
    const { boost, limiter, ctx } = played('off', 1.5);

    expect(boost.gain.value).toBe(1.5);
    expect(boost.connect).toHaveBeenLastCalledWith(limiter);
    expect(limiter.connect).toHaveBeenCalledWith(ctx.destination);
    expect(limiter.threshold.value).toBe(-3);
    expect(limiter.ratio.value).toBe(20);
  });

  it('plays quieter than the volume without the limiter', () => {
    const { boost, ctx } = played('off', 0.4);

    expect(boost.gain.value).toBe(0.4);
    expect(boost.connect).toHaveBeenLastCalledWith(ctx.destination);
  });

  it.each([
    ['boost', [0, 0, 1, 0.01, 0.25], 1.75],
    ['standard', [-24, 30, 4, 0.01, 0.25], 1.4],
    ['night', [-28, 20, 8, 0.004, 0.25], 0.9],
  ] as const)('tunes the compressor for %s', (mode, tuning, makeUp) => {
    const audio = played(mode);

    expect(compression(audio)).toEqual(tuning);
    expect(audio.gain.gain.value).toBe(makeUp);
    expect(audio.source.connect).toHaveBeenLastCalledWith(audio.comp);
  });

  it('never plays night louder than the sound left as it is', () => {
    expect(played('night').gain.gain.value).toBeLessThan(1);
  });

  it('takes the last route down before the next one', () => {
    const { source, boost } = played('night');

    expect(source.disconnect).toHaveBeenCalledOnce();
    expect(boost.disconnect).toHaveBeenCalledOnce();
  });
});
