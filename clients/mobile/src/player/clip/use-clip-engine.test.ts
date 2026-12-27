// @vitest-environment jsdom

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { player, resetEngineFixture, useClipEngine } from '#mobile/player/engine/engine.fixture';
import { nativeLog } from '#mobile/player/engine/native-log.fixture';
import { PlaybackOwnerProvider } from '#mobile/player/playback-owner';

const TRAILER = 'http://kroma.test/api/trailers/movie/1061474/Ox8ZLF6cGM0/stream?t=ticket';

function openClip(uri: string | null = TRAILER) {
  return renderHook(({ source }: { source: string | null }) => useClipEngine(source, 'Superman'), {
    initialProps: { source: uri },
    wrapper: PlaybackOwnerProvider,
  });
}

async function emit(type: string, payload: unknown = {}) {
  await act(() => Promise.resolve(player().emit(type, payload)));
}

beforeEach(resetEngineFixture);

describe('a clip that is not ready yet', () => {
  it('waits without opening anything', () => {
    const { result } = openClip(null);

    expect(result.current.waiting).toBe(true);
    expect(player().replaceAsync).not.toHaveBeenCalled();
  });

  it('opens the file the moment it arrives, titled for the lock screen', async () => {
    const { rerender } = openClip(null);

    rerender({ source: TRAILER });

    await waitFor(() =>
      expect(player().replaceAsync).toHaveBeenCalledWith({
        uri: TRAILER,
        metadata: { title: 'Superman' },
      }),
    );
  });
});

describe('a clip that plays', () => {
  it('starts on its own once the file is ready', async () => {
    const { result } = openClip();
    await emit('statusChange', { status: 'idle' });
    const early = player().play.mock.calls.length;

    await emit('statusChange', { status: 'readyToPlay' });

    expect(early).toBe(0);
    expect(player().play).toHaveBeenCalledOnce();
    expect(result.current.waiting).toBe(false);
    expect(result.current.dur).toBe(7200);
  });

  it('does not restart a viewer’s pause when the file is ready again', async () => {
    openClip();
    await emit('statusChange', { status: 'readyToPlay' });

    await emit('statusChange', { status: 'readyToPlay' });

    expect(player().play).toHaveBeenCalledOnce();
  });

  it('seeks inside the file, never past its last second', async () => {
    const { result } = openClip();
    await emit('statusChange', { status: 'readyToPlay' });

    act(() => result.current.seekTo(9000));

    expect(player().currentTime).toBe(7199);
    expect(result.current.cur).toBe(7199);
  });

  it('skips from where the clock stands', async () => {
    const { result } = openClip();
    await emit('timeUpdate', { currentTime: 30, bufferedPosition: 60 });

    act(() => result.current.skip(-10));

    expect(player().currentTime).toBe(20);
  });
});

describe('the clock of a clip', () => {
  it('waits while the player loads, until the clock moves on', async () => {
    const { result } = openClip();
    await emit('statusChange', { status: 'readyToPlay' });
    await emit('timeUpdate', { currentTime: 30, bufferedPosition: 60 });
    await emit('statusChange', { status: 'loading' });
    const whileLoading = result.current.waiting;

    await emit('timeUpdate', { currentTime: 30.5, bufferedPosition: 60 });

    expect(whileLoading).toBe(true);
    expect(result.current.waiting).toBe(false);
    expect(result.current.cur).toBe(30.5);
    expect(result.current.buffered).toBe(60);
  });

  it.each([
    ['a seek', { currentTime: 90 }, true],
    ['a clock that stands still', { currentTime: 30 }, true],
    ['a clock that moves while paused', { currentTime: 30.5 }, false],
  ])('does not take %s for playback', async (_what, { currentTime }, playing) => {
    const { result } = openClip();
    await emit('statusChange', { status: 'readyToPlay' });
    await emit('timeUpdate', { currentTime: 30, bufferedPosition: 60 });
    await emit('statusChange', { status: 'loading' });
    player().playing = playing;

    await emit('timeUpdate', { currentTime, bufferedPosition: 60 });

    expect(result.current.waiting).toBe(true);
  });

  it('never shows less buffered than played', async () => {
    const { result } = openClip();

    await emit('timeUpdate', { currentTime: 30, bufferedPosition: -1 });

    expect(result.current.buffered).toBe(30);
  });

  it('keeps an unknown length at zero and seeks as far as asked', async () => {
    player().duration = 0;
    const { result } = openClip();
    await emit('statusChange', { status: 'readyToPlay' });

    act(() => result.current.seekTo(9000));

    expect(result.current.dur).toBe(0);
    expect(result.current.cur).toBe(9000);
  });
});

describe('play and pause on a clip', () => {
  it('pauses what plays, then plays it again', async () => {
    const { result } = openClip();
    await emit('statusChange', { status: 'readyToPlay' });
    const log = nativeLog(player());

    act(() => result.current.togglePlay());
    act(() => result.current.togglePlay());

    expect(log).toEqual(['pause', 'play']);
  });

  it('follows the player when it stops by itself', async () => {
    const { result } = openClip();
    await emit('playingChange', { isPlaying: true });
    const before = result.current.playing;

    await emit('playingChange', { isPlaying: false });

    expect(before).toBe(true);
    expect(result.current.playing).toBe(false);
  });
});

describe('the end of a clip', () => {
  it('ignores an end the native player reports in the middle', async () => {
    const { result } = openClip();
    await emit('timeUpdate', { currentTime: 60, bufferedPosition: 70 });
    player().currentTime = 60;

    await emit('playToEnd');

    expect(result.current.endedNonce).toBe(0);
  });

  it('ignores the end the native player reports before anything played', async () => {
    const { result } = openClip();

    await emit('playToEnd');

    expect(result.current.endedNonce).toBe(0);
  });

  it('counts the end once playback reached it', async () => {
    const { result } = openClip();
    await emit('timeUpdate', { currentTime: 7199, bufferedPosition: 7200 });
    player().currentTime = 7199;

    await emit('playToEnd');

    expect(result.current.endedNonce).toBe(1);
  });
});

describe('a clip that cannot play', () => {
  it('fails and silences the native player when the file errors', async () => {
    const { result } = openClip();

    await emit('statusChange', { status: 'error', error: { message: 'decode' } });

    expect(result.current.failed).toBe(true);
    expect(result.current.waiting).toBe(false);
    expect(player().muted).toBe(true);
  });

  it('does not fail when the refusal comes after it was stopped', async () => {
    const refusals: ((error: Error) => void)[] = [];
    player().replaceAsync.mockReturnValueOnce(new Promise((_, reject) => refusals.push(reject)));
    const { result } = openClip();
    act(() => result.current.shutdown());

    await act(() => Promise.resolve(refusals.forEach((refuse) => refuse(new Error('late')))));

    expect(result.current.failed).toBe(false);
  });

  it('fails when the native player refuses the file', async () => {
    player().replaceAsync.mockRejectedValueOnce(new Error('refused'));

    const { result } = openClip();

    await waitFor(() => expect(result.current.failed).toBe(true));
  });
});

describe('leaving a clip', () => {
  it('silences the player before it lets the file go, once', async () => {
    const { result } = openClip();
    await emit('statusChange', { status: 'readyToPlay' });
    const log = nativeLog(player());

    await act(async () => result.current.shutdown());
    await act(async () => result.current.shutdown());

    expect(log).toEqual([
      'muted=true',
      'staysActiveInBackground=false',
      'showNowPlayingNotification=false',
      'pause',
      'open null',
    ]);
  });

  it('stops again a file that finished opening after it was left', async () => {
    let opened: (() => void) | undefined;
    player().replaceAsync.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          opened = resolve;
        }),
    );
    const { result } = openClip();
    await act(async () => result.current.shutdown());

    await act(async () => opened?.());

    expect(player().replaceAsync.mock.calls.map(([source]) => source)).toEqual([
      { uri: TRAILER, metadata: { title: 'Superman' } },
      null,
      null,
    ]);
  });

  it('does nothing more for the controls or the player', async () => {
    const { result, rerender } = openClip(null);
    await act(async () => result.current.shutdown());
    const before = { ...result.current };
    const log = nativeLog(player());

    act(() => {
      result.current.seekTo(30);
      result.current.skip(10);
      result.current.togglePlay();
    });
    await emit('statusChange', { status: 'error' });
    await emit('timeUpdate', { currentTime: 30, bufferedPosition: 60 });
    await emit('playingChange', { isPlaying: true });
    await emit('playToEnd');
    rerender({ source: TRAILER });

    expect(log).toEqual([]);
    expect({ ...result.current }).toEqual(before);
  });

  it('stops the native player and ignores what it reports afterwards', async () => {
    const { result } = openClip();

    act(() => result.current.shutdown());
    await emit('statusChange', { status: 'readyToPlay' });

    expect(player().play).not.toHaveBeenCalled();
    expect(player().muted).toBe(true);
    expect(player().showNowPlayingNotification).toBe(false);
  });

  it('stops when the screen unmounts', () => {
    const { unmount } = openClip();

    unmount();

    expect(player().pause).toHaveBeenCalled();
    expect(player().staysActiveInBackground).toBe(false);
  });
});
