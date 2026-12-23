// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { NowPlaying } from '#site/components/home/now-playing.component';
import type { LiveMarqueeProps } from '#site/components/marquee/live-marquee.component';
import { MarqueeScene } from '#site/components/marquee/marquee-scene.component';
import { shineBeams } from '#site/lib/beams/beams';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';

function FakeMarquee({ begin, on, light, isHeld }: Readonly<LiveMarqueeProps>) {
  useEffect(() => begin(), [begin]);
  return <p>{`film ${on}, lit ${light}${isHeld ? ', held' : ''}`}</p>;
}

vi.mock('#site/lib/beams/beams', () => ({ shineBeams: vi.fn() }));
vi.mock('#site/components/marquee/live-marquee.component', () => ({ LiveMarquee: FakeMarquee }));

const light = { play: vi.fn(), pause: vi.fn(), stop: vi.fn() };
let play: MockInstance<HTMLMediaElement['play']>;
let nextFrame: FrameRequestCallback | undefined;

function Page() {
  const { canvas, words, toggle, isPlaying, isShown, ...reel } = useReel();
  return (
    <div ref={words}>
      <canvas ref={canvas} />
      <MarqueeScene {...reel} />
      <NowPlaying isShown={isShown} isPlaying={isPlaying} scene={reel.scene} toggle={toggle} />
    </div>
  );
}

const film = () => document.querySelector('video') ?? expect.unreachable('there is no film');
const button = (name: string) => screen.getByRole('button', { name });

async function open() {
  const watcher = watchByHand();
  const page = render(<Page />);
  act(() => watcher.enter());
  await screen.findByText(/^film/);
  return { ...watcher, ...page };
}

function setTime(seconds: number) {
  Object.defineProperty(film(), 'currentTime', { value: seconds, writable: true });
  act(() => nextFrame?.(0));
}

beforeEach(() => {
  vi.mocked(shineBeams).mockReturnValue(light);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    nextFrame = frame;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    nextFrame = undefined;
  });
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (
    this: HTMLMediaElement,
  ) {
    await Promise.resolve();
    fireEvent(this, new Event('playing'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    fireEvent(this, new Event('pause'));
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the scene at the top of the home page', () => {
  it('plays the film once there is a television to play it on, and the beams at once', async () => {
    await open();

    expect(play).toHaveBeenCalledTimes(1);
    expect(button(m.home_hero_pause())).toBeDefined();
    expect(light.play).toHaveBeenCalled();
  });

  it('is a picture with nothing to stop for a reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { enter } = watchByHand();
    render(<Page />);

    act(() => enter());

    expect(screen.getByRole('img', { name: m.home_stage_alt() })).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(play).not.toHaveBeenCalled();
    expect(light.play).not.toHaveBeenCalled();
  });

  it('stops everything with one button, and starts it again', async () => {
    await open();

    fireEvent.click(button(m.home_hero_pause()));
    expect(screen.getByText(/held$/)).toBeDefined();
    expect(light.pause).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(button(m.home_hero_play())));

    expect(screen.queryByText(/held$/)).toBeNull();
    expect(button(m.home_hero_pause())).toBeDefined();
  });

  it('shows the film that plays, in its light, and names it', async () => {
    await open();
    expect(screen.getByText(/^film 0/)).toBeDefined();

    setTime(8);

    expect(screen.getByText('film 1, lit #ffc765')).toBeDefined();
    expect(screen.getByText('Sprite Fright')).toBeDefined();
  });

  it('offers to play when the browser refused to', async () => {
    play.mockRejectedValue(new Error('refused'));

    await open();

    expect(button(m.home_hero_play())).toBeDefined();
  });

  it('stops the film once the reader is far away', async () => {
    const { leave } = await open();
    await screen.findByRole('button', { name: m.home_hero_pause() });

    await act(async () => leave());

    expect(button(m.home_hero_play())).toBeDefined();
  });

  it('puts the light out when the page closes', async () => {
    const { unmount } = await open();

    unmount();

    expect(light.stop).toHaveBeenCalledTimes(1);
    expect(nextFrame).toBeUndefined();
  });
});
