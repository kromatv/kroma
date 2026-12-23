// @vitest-environment jsdom
import { useFrame, useLoader } from '@react-three/fiber';
import { cleanup, renderHook } from '@testing-library/react';
import { SRGBColorSpace, Texture } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { SCENES } from '#site/lib/reel';
import { useFilm } from './use-film.hook';
import { useScreen } from './use-screen.hook';

vi.mock('@react-three/fiber', () => ({ useLoader: vi.fn(), useFrame: vi.fn() }));

const OUTLINE = { wide: 1, tall: 0.6, round: 0 };
const pictures = SCENES.map(() => new Texture());

function draw() {
  const [onFrame] = vi.mocked(useFrame).mock.lastCall ?? [];
  Reflect.apply(onFrame ?? expect.unreachable('nothing is drawn'), undefined, [{}, 10]);
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('useScreen', () => {
  it('shows KROMA with the film that is on, on this device', () => {
    vi.mocked(useLoader).mockReturnValue(pictures);

    const { result } = renderHook(() => useScreen('tablet', OUTLINE, 2));
    draw();

    expect(vi.mocked(useLoader).mock.lastCall?.[1]).toHaveLength(SCENES.length);
    expect(result.current.shown.value).toBe(pictures[2]);
    expect(pictures[2]?.colorSpace).toBe(SRGBColorSpace);
  });

  it('gives the screen back when the scene is gone', () => {
    vi.mocked(useLoader).mockReturnValue(pictures);
    const { result, unmount } = renderHook(() => useScreen('phone', OUTLINE, 0));
    const gone = vi.fn();
    result.current.addEventListener('dispose', gone);

    unmount();

    expect(gone).toHaveBeenCalledTimes(1);
  });
});

describe('useFilm', () => {
  it('shows KROMA over the film, in the colours of the film', () => {
    vi.mocked(useLoader).mockReturnValue(pictures);
    const film = document.createElement('video');

    const { result, unmount } = renderHook(() => useFilm(film, 1));
    draw();

    expect(result.current.uniforms.uMenu?.value).toBe(pictures[1]);
    expect(result.current.uniforms.uFilm?.value).toHaveProperty('image', film);
    unmount();
  });
});

describe('usePlayer', () => {
  it('plays the same film on every screen of a scene, and gives each back', () => {
    const film = document.createElement('video');
    const { result, unmount } = renderHook(() => {
      const shot = useShot(film);
      return { shot, player: usePlayer(shot, OUTLINE) };
    });
    const gone = vi.fn();
    result.current.player.addEventListener('dispose', gone);
    result.current.shot.addEventListener('dispose', gone);

    unmount();

    expect(result.current.player.uniforms.uFilm?.value).toBe(result.current.shot);
    expect(gone).toHaveBeenCalledTimes(2);
  });
});
