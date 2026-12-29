import type { GlFilmViewProps } from '@kromatv/gl-film';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENS, RESTS } from '#ui/lib/brand/light/score';
import { fakeTimers, pass } from '#ui/timers.fixture';

const film = vi.hoisted((): { props: GlFilmViewProps | null } => ({ props: null }));

const remote = vi.hoisted(() => ({ press: (_event: { eventType: string }): void => undefined }));

const loads = vi.hoisted(() => vi.fn<(source: unknown) => void>());

const sound = vi.hoisted(() => ({
  loop: true,
  volume: 1,
  currentTime: 0,
  audioMixingMode: 'auto',
  play: vi.fn(),
  pause: vi.fn(),
  playing: (_event: { isPlaying: boolean }): void => undefined,
  addListener(_name: string, listener: (event: { isPlaying: boolean }) => void) {
    sound.playing = listener;
    return { remove: vi.fn() };
  },
}));

vi.mock('@kromatv/gl-film', () => ({
  GlFilmView: (props: GlFilmViewProps) => {
    film.props = props;
    return null;
  },
}));

vi.mock('expo-video', () => ({
  useVideoPlayer: (source: unknown, setUp: (player: unknown) => void) => {
    loads(source);
    setUp(sound);
    return sound;
  },
}));

vi.mock('react-native', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-native')>()),
  useTVEventHandler: (handler: (event: { eventType: string }) => void) => {
    remote.press = handler;
  },
}));

const { KromaIntro } = await import('./kroma-intro.component');

fakeTimers();

const NOW = 1_000_000;

beforeEach(() => {
  vi.setSystemTime(NOW);
  Object.assign(sound, { volume: 1, currentTime: 0, play: vi.fn(), pause: vi.fn() });
});

function begin() {
  const onDone = vi.fn();
  render(<KromaIntro isAppReady={false} onDone={onDone} />);
  act(() => film.props?.onReady?.());
  act(() => sound.playing({ isPlaying: true }));
  return { onDone };
}

describe('the brand film on a device', () => {
  it('plays its sound beside the music of other apps, and begins when it is heard', () => {
    begin();

    expect(sound).toMatchObject({ loop: false, audioMixingMode: 'mixWithOthers' });
    expect(sound.play).toHaveBeenCalledOnce();
    expect(film.props?.begun).toBe(NOW);
  });

  it('moves a sound that comes late to where the film is', () => {
    render(<KromaIntro isAppReady={false} onDone={vi.fn()} />);
    act(() => film.props?.onReady?.());
    pass(1400);

    act(() => sound.playing({ isPlaying: true }));

    expect(sound.currentTime).toBeCloseTo(1);
  });

  it('stays where it is when the sound stops', () => {
    begin();
    pass(3000);

    act(() => sound.playing({ isPlaying: false }));

    expect(sound.currentTime).toBe(0);
  });

  it('is skipped by the remote, and fades its sound out', () => {
    begin();
    pass(1000);

    act(() => remote.press({ eventType: 'select' }));
    pass(300);

    expect(film.props?.begun).toBe(NOW + 1000 - OPENS * 1000);
    expect(sound.volume).toBe(0);
    expect(sound.pause).toHaveBeenCalledOnce();
  });

  it('is not skipped by a step of the remote', () => {
    begin();

    act(() => remote.press({ eventType: 'down' }));

    expect(film.props?.begun).toBe(NOW);
  });

  it('plays its end alone without a sound', () => {
    render(<KromaIntro isWhole={false} isAppReady={false} onDone={vi.fn()} />);

    act(() => film.props?.onReady?.());
    pass(0);

    expect(loads).toHaveBeenLastCalledWith(null);
    expect(sound.play).not.toHaveBeenCalled();
    expect(film.props?.begun).toBe(NOW - RESTS * 1000);
  });

  it('goes on without a sound that the device cannot play', () => {
    sound.play.mockImplementation(() => {
      throw new Error('no decoder');
    });
    render(<KromaIntro isAppReady={false} onDone={vi.fn()} />);

    act(() => film.props?.onReady?.());
    pass(400);

    expect(film.props?.begun).toBe(NOW + 400);
  });
});
