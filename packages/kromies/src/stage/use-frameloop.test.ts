// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFrameloop } from './use-frameloop.hook';

interface Reader {
  scrolls: (onScreen: boolean) => void;
  asksForLessMotion: (less: boolean) => void;
}

type Report = (entries: { isIntersecting: boolean }[]) => void;

let reader: Reader;

beforeEach(() => {
  const query = Object.assign(new EventTarget(), { matches: false });
  const observers: Report[] = [];
  vi.stubGlobal('matchMedia', () => query);
  vi.stubGlobal('IntersectionObserver', function observer(report: Report) {
    observers.push(report);
    return { observe: () => undefined, disconnect: () => undefined };
  });
  reader = {
    scrolls: (onScreen) => act(() => observers[0]?.([{ isIntersecting: onScreen }])),
    asksForLessMotion: (less) =>
      act(() => {
        query.matches = less;
        query.dispatchEvent(new Event('change'));
      }),
  };
});

function onAStage(settings?: { paused: boolean }) {
  const box = { current: document.createElement('div') };
  return renderHook(() => useFrameloop(box, settings)).result;
}

describe('useFrameloop', () => {
  it('draws every frame while the reader sees the stage', () => {
    expect(onAStage().current).toBe('always');
  });

  it('draws nothing off the screen, and starts again when it is back', () => {
    const loop = onAStage();

    reader.scrolls(false);
    const away = loop.current;
    reader.scrolls(true);

    expect([away, loop.current]).toEqual(['never', 'always']);
  });

  it('draws every frame of a stage that has no box to watch', () => {
    const box = { current: null };

    const { result } = renderHook(() => useFrameloop(box));

    expect(result.current).toBe('always');
  });

  it('draws nothing while the page holds it', () => {
    expect(onAStage({ paused: true }).current).toBe('never');
  });

  it('draws only what changes for a reader who asked for less motion', () => {
    const loop = onAStage();

    reader.asksForLessMotion(true);

    expect(loop.current).toBe('demand');
  });
});
