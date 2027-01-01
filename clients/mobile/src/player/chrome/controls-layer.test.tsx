import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dub, episodeOf } from '#mobile/lib/downloads/media-item.fixture';
import {
  button,
  FILM,
  filmEngine,
  NEXT,
  openChrome,
  press,
  wait,
} from '#mobile/player/player-chrome.fixture';

beforeEach(() => {
  vi.useFakeTimers();
});

const almostGone = () => wait(3000);

describe('the title bar', () => {
  it('names a film and goes back', () => {
    const { onBack } = openChrome();

    press('common.back');

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('names the series, then the episode and its place in it', () => {
    openChrome({ item: episodeOf('office') });

    expect(screen.getByText('The Office')).toBeTruthy();
    expect(screen.getByText('S02E01 · The Dundies')).toBeTruthy();
  });
});

describe('who is on screen', () => {
  it('hangs under the title and leaves with the controls', () => {
    openChrome({ scene: <span>Ada Moreau</span> });
    const shown = screen.queryByText('Ada Moreau');

    almostGone();
    almostGone();

    expect(shown).not.toBeNull();
    expect(screen.queryByText('Ada Moreau')).toBeNull();
  });
});

describe('the shortcuts to the settings', () => {
  it.each([
    ['player.audioTracks', 'audio'],
    ['player.subtitles', 'subtitles'],
    ['player.speed', 'speed'],
    ['player.settings', undefined],
  ])('%s opens on %s and keeps the controls up', (shortcut, view) => {
    const { onOpenSheet } = openChrome();
    almostGone();

    press(shortcut);
    almostGone();

    expect(onOpenSheet).toHaveBeenCalledExactlyOnceWith(view);
    expect(button(shortcut)).not.toBeNull();
  });

  it.each([
    ['a stream', { item: { ...FILM, audioTracks: [dub(0, 'fr')] } }],
    ['a download', { engine: filmEngine({ offline: true }) }],
  ])('leave the audio out when %s has no choice of it', (_what, props) => {
    openChrome(props);

    expect(button('player.audioTracks')).toBeNull();
    expect(button('player.subtitles')).not.toBeNull();
  });
});

describe('the other shortcuts', () => {
  it.each([
    ['cast.moveToTv', 'onCast'],
    ['player.pip', 'onPip'],
  ] as const)('%s runs and keeps the controls up', (shortcut, handler) => {
    const run = vi.fn();
    openChrome({ [handler]: run });
    almostGone();

    press(shortcut);
    almostGone();

    expect(run).toHaveBeenCalledOnce();
    expect(button(shortcut)).not.toBeNull();
  });

  it('plays what follows, and leaves fullscreen', () => {
    const onPlayNext = vi.fn();
    const onFullscreen = vi.fn();
    openChrome({ next: NEXT, onPlayNext, onFullscreen });

    press('player.nextEpisode');
    press('player.exitFullscreen');

    expect(onPlayNext).toHaveBeenCalledOnce();
    expect(onFullscreen).toHaveBeenCalledOnce();
  });

  it('are left out when the player cannot do them', () => {
    openChrome({ next: NEXT });

    const missing = [
      'player.nextEpisode',
      'cast.moveToTv',
      'player.pip',
      'player.exitFullscreen',
    ].filter((name) => button(name) === null);

    expect(missing).toHaveLength(4);
  });
});

describe('the transport', () => {
  it('plays, pauses and skips ten seconds, keeping the controls up', () => {
    const { engine } = openChrome();
    almostGone();

    press('player.back10');
    press('player.pause');
    press('player.fwd10');
    almostGone();

    expect(engine.togglePlay).toHaveBeenCalledOnce();
    expect(vi.mocked(engine.skip).mock.calls).toEqual([[-10], [10]]);
    expect(button('player.pause')).not.toBeNull();
  });

  it('offers to play a paused film', () => {
    openChrome({ engine: filmEngine({ playing: false }) });

    expect(button('player.play')).not.toBeNull();
  });

  it('stays while the film waits for the network', () => {
    openChrome({ engine: filmEngine({ waiting: true }) });

    wait(4000);

    expect(button('player.pause')).not.toBeNull();
  });
});
