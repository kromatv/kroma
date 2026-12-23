// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filmsByHand } from '#site/components/cinema/films.fixture';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { NowPlaying } from '#site/components/home/now-playing.component';
import { deviceByHand } from '#site/lib/device.fixture';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { DevicesScene } from './devices-scene.component';
import type { LiveDevicesProps } from './live-devices.component';

function FakeDevices({ begin, on, isHeld }: Readonly<LiveDevicesProps>) {
  useEffect(() => begin(), [begin]);
  return <p>{`film ${on}${isHeld ? ', held' : ''}`}</p>;
}

vi.mock('#site/components/devices/live-devices.component', () => ({ LiveDevices: FakeDevices }));

let films: ReturnType<typeof filmsByHand>;

function Page() {
  const { toggle, isPlaying, isShown, ...reel } = useReel();
  return (
    <div>
      <DevicesScene {...reel} />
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

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
  films = filmsByHand();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('DevicesScene', () => {
  it('plays the film once there are devices to play it on', async () => {
    await open();

    expect(films.play).toHaveBeenCalledTimes(1);
    expect(button(m.home_hero_pause())).toBeDefined();
  });

  it('is a picture with nothing to stop for a reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { enter } = watchByHand();
    render(<Page />);

    act(() => enter());

    expect(screen.getByRole('img', { name: m.home_stage_alt() })).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(films.play).not.toHaveBeenCalled();
  });

  it('stops everything with one button, and starts it again', async () => {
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

    films.goTo(film(), 8);

    expect(screen.getByText('film 1')).toBeDefined();
    expect(screen.getByText('Sprite Fright')).toBeDefined();
  });

  it('offers to play when the browser refused to', async () => {
    films.play.mockRejectedValue(new Error('refused'));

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

    expect(films.isFollowed()).toBe(false);
  });
});
