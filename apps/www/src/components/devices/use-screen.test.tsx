// @vitest-environment jsdom
import { useFrame } from '@react-three/fiber';
import { cleanup, renderHook } from '@testing-library/react';
import { Texture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSlides } from '#site/components/scene/use-picture.hook';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { SCENES } from '#site/lib/reel';
import { useFilm } from './use-film.hook';
import { useScreen } from './use-screen.hook';

vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn() }));
vi.mock('#site/components/scene/use-picture.hook', () => ({ useSlides: vi.fn() }));

const OUTLINE = { wide: 1, tall: 0.6, round: 0 };
const pictures = SCENES.map(() => new Texture());

let load: ReturnType<typeof vi.spyOn>;

function draw() {
  const [onFrame, order] = vi.mocked(useFrame).mock.lastCall ?? [];
  expect(order, 'comes before the scene is drawn').toBeLessThan(0);
  Reflect.apply(onFrame ?? expect.unreachable('nothing is drawn'), undefined, [{}, 10]);
}

beforeEach(() => {
  vi.mocked(useSlides).mockImplementation((_, on) => () => pictures[on]);
  load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('useScreen', () => {
  it('shows KROMA with the film that is on, on this device', () => {
    const { result } = renderHook(() => useScreen('tablet', OUTLINE, 2));
    draw();

    const [addresses = []] = vi.mocked(useSlides).mock.lastCall ?? [];

    expect(addresses).toHaveLength(SCENES.length);
    expect(addresses[0]).toContain('tablet-');
    expect(result.current.shown.value).toBe(pictures[2]);
  });

  it('gives the screen back when the scene is gone', () => {
    const { result, unmount } = renderHook(() => useScreen('phone', OUTLINE, 0));
    const gone = vi.fn();
    result.current.addEventListener('dispose', gone);

    unmount();

    expect(gone).toHaveBeenCalledTimes(1);
  });
});

describe('useFilm', () => {
  it('shows KROMA over the film, in the colours of the film', () => {
    const film = document.createElement('video');

    const { result } = renderHook(() => useFilm(film, 1));
    draw();

    expect(result.current.uniforms.uMenu?.value).toBe(pictures[1]);
    expect(result.current.uniforms.uFilm?.value).toHaveProperty('image', film);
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

  it('has one picture of a film until the scene is gone, and then lets the film go', () => {
    const film = document.createElement('video');
    const [first, second] = [renderHook(() => useShot(film)), renderHook(() => useShot(film))];
    const { current: shot } = first.result;
    expect(second.result.current).toBe(shot);

    first.unmount();
    second.unmount();
    const next = renderHook(() => useShot(film));

    expect(load).toHaveBeenCalled();
    expect(next.result.current).not.toBe(shot);
  });
});
