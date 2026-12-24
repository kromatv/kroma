// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { Color } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { reelLight } from '#site/lib/reel-light';
import { useReelLight } from './use-reel-light.hook';

const half = () => 0.5;

afterEach(cleanup);

function filmAt(seconds: number): HTMLVideoElement {
  const film = document.createElement('video');
  film.currentTime = seconds;
  return film;
}

describe('useReelLight', () => {
  it('has the colour of the film at the second it is at', () => {
    const film = filmAt(8);
    const { result } = renderHook(() => useReelLight(film));

    expect(result.current()).toEqual(reelLight(8, new Color()));
    film.currentTime = 16;

    expect(result.current()).toEqual(reelLight(16, new Color()));
  });

  it('is as dim as its screen', () => {
    const film = filmAt(16);
    const { result } = renderHook(() => useReelLight(film, half));

    expect(result.current().r).toBeCloseTo(reelLight(16, new Color()).r / 2);
  });
});
