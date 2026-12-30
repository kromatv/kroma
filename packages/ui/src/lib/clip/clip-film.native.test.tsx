import { act, render, screen } from '@testing-library/react';
import { Animated, Text } from 'react-native';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { ClipFilmProps } from './clip-film.types';

type Told = (event: { status: string }) => void;

class FakePlayer {
  muted = false;
  volume = 1;
  audioMixingMode = 'auto';
  allowsExternalPlayback = true;
  showNowPlayingNotification = true;
  keepScreenOnWhilePlaying = true;
  released = false;
  readonly heard = new Map<string, Told>();
  readonly play = vi.fn(() => this.mustBeHeld());
  readonly pause = vi.fn(() => this.mustBeHeld());

  addListener(event: string, told: Told) {
    this.heard.set(event, told);
    return { remove: () => this.heard.delete(event) };
  }

  private mustBeHeld() {
    if (this.released) {
      throw new Error('NotFoundException: native shared object');
    }
  }
}

interface Shown {
  onFirstFrameRender: () => void;
  nativeControls: boolean;
  useExoShutter: boolean;
}

interface Expo {
  player: unknown;
  source: unknown;
  view: Mock<(props: Shown) => null>;
}

const expo = vi.hoisted<Expo>(() => ({
  player: null,
  source: null,
  view: vi.fn(() => null),
}));

vi.mock('expo-video', () => ({
  VideoView: expo.view,
  useVideoPlayer: (source: unknown, setup: (player: unknown) => void) => {
    expo.source = source;
    setup(expo.player);
    return expo.player;
  },
}));

import { ClipFilm } from './clip-film.component';

let player = new FakePlayer();

beforeEach(() => {
  player = new FakePlayer();
  expo.player = player;
});

const mount = (props: Partial<ClipFilmProps> = {}) => {
  const onPicture = vi.fn();
  const onOver = vi.fn();
  const clip = (more: Partial<ClipFilmProps> = {}) => (
    <ClipFilm
      src="https://kroma.test/a.mp4"
      playing
      shown={false}
      fadeMs={700}
      sound={false}
      onSilenced={vi.fn()}
      onPicture={onPicture}
      onOver={onOver}
      {...props}
      {...more}
    >
      <Text testID="clip-veil">veil</Text>
    </ClipFilm>
  );
  const view = render(clip());
  return {
    onPicture,
    onOver,
    unmount: view.unmount,
    turn: (more: Partial<ClipFilmProps>) => view.rerender(clip(more)),
  };
};

describe('ClipFilm on the platform player', () => {
  it('plays without a sound and leaves other apps and televisions alone', () => {
    mount();

    expect(player.play).toHaveBeenCalledOnce();
    expect([player.muted, player.audioMixingMode, player.allowsExternalPlayback]).toEqual([
      true,
      'mixWithOthers',
      false,
    ]);
  });

  it('is no film of the device: nothing on its lock screen, and its screen may sleep', () => {
    mount();

    expect([player.showNowPlayingNotification, player.keepScreenOnWhilePlaying]).toEqual([
      false,
      false,
    ]);
  });

  it('keeps the file it has read, and lays nothing of the platform on the picture', () => {
    mount();

    expect(expo.source).toEqual({ uri: 'https://kroma.test/a.mp4', useCaching: true });
    expect(expo.view.mock.calls.at(-1)?.[0]).toMatchObject({
      nativeControls: false,
      useExoShutter: false,
    });
  });

  it('reads a playlist as it comes, and keeps none of it', () => {
    mount({ src: 'https://kroma.test/live.m3u8', streamed: true });

    expect(expo.source).toEqual({ uri: 'https://kroma.test/live.m3u8', contentType: 'hls' });
  });

  it('is heard when it is given its sound, once its picture is there', () => {
    const { turn } = mount({ sound: true });
    expect([player.muted, player.volume]).toEqual([false, 0]);

    turn({ shown: true });

    expect(player.volume).toBe(1);
  });

  it('holds its picture when it no longer plays', () => {
    const { turn } = mount();

    turn({ playing: false });

    expect(player.pause).toHaveBeenCalledOnce();
  });

  it('says when its first picture is there, when it ends and when it cannot be read', () => {
    const { onPicture, onOver } = mount();

    expo.view.mock.calls.at(-1)?.[0].onFirstFrameRender();
    expect(onPicture).toHaveBeenCalledOnce();
    act(() => player.heard.get('statusChange')?.({ status: 'loading' }));
    expect(onOver).not.toHaveBeenCalled();
    act(() => player.heard.get('statusChange')?.({ status: 'error' }));
    act(() => player.heard.get('playToEnd')?.({ status: 'idle' }));

    expect(onOver).toHaveBeenCalledTimes(2);
  });

  it('rests out of sight, and fades in off the main thread', () => {
    const fades = vi.spyOn(Animated, 'timing');
    const { turn } = mount();
    expect(fades).not.toHaveBeenCalled();

    expect(screen.getByTestId('clip-veil').parentElement?.style.opacity).toBe('0');
    turn({ shown: true });

    expect(fades.mock.lastCall?.[1]).toMatchObject({
      toValue: 1,
      duration: 700,
      useNativeDriver: true,
    });
  });

  it('outlives a player the platform let go of first, and stops listening when it goes', () => {
    const { turn, unmount } = mount();
    player.released = true;

    expect(() => turn({ playing: false })).not.toThrow();
    unmount();

    expect(player.heard.size).toBe(0);
  });
});
