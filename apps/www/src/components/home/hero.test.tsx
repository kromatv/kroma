// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { NowPlaying } from '#site/components/home/now-playing.component';
import { Stage } from '#site/components/home/stage.component';
import { shineBeams } from '#site/lib/beams/beams';
import { m } from '#site/paraglide/messages';

vi.mock('#site/lib/beams/beams', () => ({ shineBeams: vi.fn() }));

const light = { play: vi.fn(), pause: vi.fn(), stop: vi.fn() };
let paused = true;
let play: MockInstance<HTMLMediaElement['play']>;
let nextFrame: FrameRequestCallback | undefined;

function Page() {
  const { canvas, words, toggle, isPlaying, ...film } = useReel();
  return (
    <div ref={words}>
      <canvas ref={canvas} />
      <Stage {...film} />
      <NowPlaying isPlaying={isPlaying} scene={film.scene} toggle={toggle} />
    </div>
  );
}

const open = () =>
  act(async () => {
    render(<Page />);
  });
const film = () => screen.getByLabelText(/./, { selector: 'video' });
const plates = () => [...document.querySelectorAll('.stage-plate')];
const menus = () => [...document.querySelectorAll('[src*="menu-"]')];
const lit = () => plates().findIndex(({ classList }) => classList.contains('stage-on'));

function setTime(seconds: number) {
  Object.defineProperty(film(), 'currentTime', { value: seconds, writable: true });
  act(() => nextFrame?.(0));
}

beforeEach(() => {
  paused = true;
  vi.mocked(shineBeams).mockReturnValue(light);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    nextFrame = frame;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    nextFrame = undefined;
  });
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused);
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {
    paused = false;
    await Promise.resolve();
    fireEvent(film(), new Event('playing'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
    paused = true;
    fireEvent(film(), new Event('pause'));
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Stage', () => {
  it('plays the films and the beams as the page opens', async () => {
    await open();

    expect(screen.getByRole('button', { name: m.home_hero_pause() })).toBeDefined();
    expect(light.play).toHaveBeenCalled();
  });

  it('shows one still for the reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));

    render(<Page />);

    expect(screen.getByRole('button', { name: m.home_hero_play() })).toBeDefined();
    expect(plates()).toHaveLength(1);
    expect(menus()).toHaveLength(0);
    expect(screen.getByAltText(m.home_stage_alt())).toBeDefined();
    expect(light.play).not.toHaveBeenCalled();
  });

  it('stops both with one button, and starts both again', async () => {
    await open();

    fireEvent.click(screen.getByRole('button', { name: m.home_hero_pause() }));
    expect(light.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: m.home_hero_play() }));

    expect(paused).toBe(false);
  });

  it('lights the stage with the film that plays and names it', async () => {
    await open();
    expect(lit()).toBe(0);

    setTime(8);

    expect(screen.getByText('Sprite Fright')).toBeDefined();
    expect(lit()).toBe(1);
    expect(menus().map(({ classList }) => classList.contains('stage-on'))).toEqual([
      false,
      true,
      false,
      false,
      false,
    ]);
  });

  it('describes the stage once', async () => {
    await open();

    expect(screen.getAllByAltText(m.home_stage_alt())).toHaveLength(1);
  });

  it('keeps the still when the browser refuses to play', async () => {
    play.mockRejectedValue(new Error('refused'));

    render(<Page />);
    await act(async () => undefined);

    expect(screen.getByRole('button', { name: m.home_hero_play() })).toBeDefined();
    expect(plates()).toHaveLength(1);
  });

  it('puts the light out when the page closes', () => {
    render(<Page />).unmount();

    expect(light.stop).toHaveBeenCalledTimes(1);
    expect(nextFrame).toBeUndefined();
  });
});
