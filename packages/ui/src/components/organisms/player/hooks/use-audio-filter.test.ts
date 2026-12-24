// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { createElement, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '#ui/map-store.fixture';
import { stubAudio } from '../lib/audio.fixture';
import { useAudioFilter } from './use-audio-filter.hook';

const videoRef = () => ({ current: document.createElement('video') });

beforeEach(() => {
  memoryStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function filter(boost?: number) {
  const ref = videoRef();
  return renderHook(({ level }) => useAudioFilter(ref, 'k1', level), {
    initialProps: { level: boost },
  });
}

const NO_VIDEO = { current: null };

function SupportProbe() {
  return String(useAudioFilter(NO_VIDEO, 'k1').supported);
}

describe('useAudioFilter', () => {
  it('reports support when the browser has Web Audio', () => {
    stubAudio();

    expect(filter().result.current.supported).toBe(true);
  });

  it('reports no support where there is no AudioContext', () => {
    vi.stubGlobal('AudioContext', undefined);

    expect(filter().result.current.supported).toBe(false);
  });

  it('claims no support in a page drawn on a server, which cannot know', () => {
    stubAudio();

    expect(renderToString(createElement(SupportProbe))).toBe('false');
  });

  it('starts from the remembered mode', () => {
    stubAudio();
    memoryStorage().set('kroma.audioFilter', 'standard');

    expect(filter().result.current.mode).toBe('standard');
  });

  it('remembers a mode the viewer picks', () => {
    stubAudio();
    const store = memoryStorage();
    const { result } = filter();

    act(() => result.current.setMode('night'));

    expect(result.current.mode).toBe('night');
    expect(store.get('kroma.audioFilter')).toBe('night');
  });

  it('still switches when the store refuses the write', () => {
    stubAudio();
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('denied');
      },
    });
    const { result } = filter();

    act(() => result.current.setMode('night'));

    expect(result.current.mode).toBe('night');
  });

  it('builds no graph at all while the mode is off', () => {
    const { ctx } = stubAudio();

    filter();

    expect(ctx.createMediaElementSource).not.toHaveBeenCalled();
  });

  it('waits for a video before it builds anything', () => {
    const { ctx } = stubAudio();

    renderHook(() => useAudioFilter({ current: null }, 'k1', 1.5));

    expect(ctx.createMediaElementSource).not.toHaveBeenCalled();
  });

  it('sends the sound through the compressor once enabled', () => {
    const { source, comp } = stubAudio();
    const { result } = filter();

    act(() => result.current.setMode('standard'));

    expect(source.connect).toHaveBeenLastCalledWith(comp);
  });

  it('keeps one graph as the level goes past 100% and back', () => {
    const { ctx, boost, limiter } = stubAudio();
    const { rerender } = filter(2);
    const past = [boost.gain.value, boost.connect.mock.lastCall];

    rerender({ level: 1 });

    expect(past).toEqual([2, [limiter]]);
    expect(boost.gain.value).toBe(1);
    expect(boost.connect).toHaveBeenLastCalledWith(ctx.destination);
    expect(ctx.createMediaElementSource).toHaveBeenCalledOnce();
  });

  it('builds a graph of its own for a remounted element', () => {
    const { ctx } = stubAudio();
    const { result, rerender } = renderHook(({ ref, key }) => useAudioFilter(ref, key), {
      initialProps: { ref: videoRef(), key: 'k1' },
    });
    act(() => result.current.setMode('standard'));

    rerender({ ref: videoRef(), key: 'k2' });

    expect(ctx.createMediaElementSource).toHaveBeenCalledTimes(2);
  });

  it('keeps one source for a video through the effects StrictMode replays', async () => {
    const { ctx } = stubAudio();
    const ref = videoRef();
    const view = renderHook(() => useAudioFilter(ref, 'strict', 1.5), { wrapper: StrictMode });
    await act(() => Promise.resolve());
    const closedEarly = ctx.close.mock.calls.length;

    view.unmount();
    await Promise.resolve();

    expect(closedEarly).toBe(0);
    expect(ctx.createMediaElementSource).toHaveBeenCalledOnce();
    expect(ctx.close).toHaveBeenCalledOnce();
  });
});
