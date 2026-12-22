// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { shineBeams } from '#site/lib/beams/beams';
import { m } from '#site/paraglide/messages';
import { FilmScreen } from './film-screen.component';
import { useReel } from './use-reel.hook';

vi.mock('#site/lib/beams/beams', () => ({ shineBeams: vi.fn() }));

const light = { play: vi.fn(), pause: vi.fn(), stop: vi.fn() };
let paused = true;
let play: MockInstance<HTMLMediaElement['play']>;
let nextFrame: FrameRequestCallback | undefined;

function Page() {
  const { canvas, words, ...reel } = useReel();
  return (
    <div ref={words}>
      <canvas ref={canvas} />
      <FilmScreen {...reel} />
    </div>
  );
}

const open = () =>
  act(async () => {
    render(<Page />);
  });
const film = () => screen.getByLabelText(/./, { selector: 'video' });
const bars = () =>
  [...document.querySelectorAll<HTMLElement>('.film-played')].map(({ style }) => style.scale);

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

describe('FilmScreen', () => {
  it('plays the films and the beams as the page opens', async () => {
    await open();

    expect(screen.getByRole('button', { name: m.home_hero_pause() })).toBeDefined();
    expect(light.play).toHaveBeenCalled();
  });

  it('waits for the reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));

    render(<Page />);

    expect(screen.getByRole('button', { name: m.home_hero_play() })).toBeDefined();
    expect(light.play).not.toHaveBeenCalled();
  });

  it('stops both with one button, and starts both again', async () => {
    await open();

    fireEvent.click(screen.getByRole('button', { name: m.home_hero_pause() }));
    expect(light.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: m.home_hero_play() }));

    expect(paused).toBe(false);
  });

  it('names the film on screen and fills its part of the timeline', async () => {
    await open();

    setTime(8);

    expect(screen.getByText('Sprite Fright')).toBeDefined();
    expect(bars().slice(0, 3)).toEqual(['1 1', expect.stringMatching(/^0\.1/), '0 1']);
    expect(screen.getByRole('button', { name: 'Sprite Fright' }).ariaCurrent).toBe('true');
  });

  it('jumps to a film and plays it', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<Page />);

    fireEvent.click(screen.getByRole('button', { name: 'Charge' }));

    expect(film()).toHaveProperty('currentTime', expect.closeTo(22.217, 3));
    expect(paused).toBe(false);
  });

  it('keeps the poster when the browser refuses to play', async () => {
    play.mockRejectedValue(new Error('refused'));

    render(<Page />);
    await act(async () => undefined);

    expect(screen.getByRole('button', { name: m.home_hero_play() })).toBeDefined();
  });

  it('puts the light out when the page closes', () => {
    render(<Page />).unmount();

    expect(light.stop).toHaveBeenCalledTimes(1);
    expect(nextFrame).toBeUndefined();
  });
});
