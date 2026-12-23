// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { NowPlaying } from '#site/components/home/now-playing.component';
import type { LiveTelevisionProps } from '#site/components/television/live-television.component';
import { TelevisionScene } from '#site/components/television/television-scene.component';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';

function FakeTelevision({ begin, on, isHeld }: Readonly<LiveTelevisionProps>) {
  useEffect(() => begin(), [begin]);
  return <p>{`film ${on}${isHeld ? ', held' : ''}`}</p>;
}

vi.mock('#site/components/television/live-television.component', () => ({
  LiveTelevision: FakeTelevision,
}));

let play: MockInstance<HTMLMediaElement['play']>;
let nextFrame: FrameRequestCallback | undefined;

function Page() {
  const { toggle, isPlaying, isShown, ...reel } = useReel();
  return (
    <div>
      <TelevisionScene {...reel} />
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

describe('the television of the home page', () => {
  it('plays the film once there is a television to play it on', async () => {
    await open();

    expect(play).toHaveBeenCalledTimes(1);
    expect(button(m.home_hero_pause())).toBeDefined();
  });

  it('is a picture with nothing to stop for a reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { enter } = watchByHand();
    render(<Page />);

    act(() => enter());

    expect(screen.getByRole('img', { name: m.home_stage_alt() })).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(play).not.toHaveBeenCalled();
  });

  it('stops the film with one button, and starts it again', async () => {
    await open();

    fireEvent.click(button(m.home_hero_pause()));
    expect(screen.getByText(/held$/)).toBeDefined();
    await act(async () => fireEvent.click(button(m.home_hero_play())));

    expect(screen.queryByText(/held$/)).toBeNull();
    expect(button(m.home_hero_pause())).toBeDefined();
  });

  it('shows the film that plays, and names it', async () => {
    await open();
    expect(screen.getByText(/^film 0/)).toBeDefined();

    setTime(8);

    expect(screen.getByText('film 1')).toBeDefined();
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

  it('follows the film no longer when the page closes', async () => {
    const { unmount } = await open();

    unmount();

    expect(nextFrame).toBeUndefined();
  });
});
