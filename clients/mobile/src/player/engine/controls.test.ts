// @vitest-environment jsdom

import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT,
  ITEM,
  open,
  playFor,
  player,
  reachReady,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';
import { nativeLog } from './native-log.fixture';

const FILE = 'file:///film.mp4';
const french = { id: 'fr', language: 'fr', label: 'French' };
const english = { id: 'en', language: 'en', label: 'English' };

beforeEach(resetEngineFixture);

async function playing(localUri?: string) {
  const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, localUri));
  await reachReady();
  await playFor(60);
  return { result, log: nativeLog(player()) };
}

async function onServerCopy() {
  const { result, log } = await playing();
  act(() => result.current.setAudio(1));
  await waitFor(() => expect(log).toContain('open hls://itm_1@60'));
  await reachReady();
  await playFor(20);
  log.length = 0;
  return { result, log };
}

describe('seeking in the file', () => {
  it('moves the native clock and nothing else', async () => {
    const { result, log } = await playing();

    act(() => result.current.seekTo(4000));

    expect(log).toEqual(['currentTime=4000']);
    expect(result.current.cur).toBe(4000);
  });

  it('stops one second short of the end', async () => {
    const { result } = await playing();

    act(() => result.current.seekTo(90_000));

    expect(result.current.cur).toBe(7199);
  });

  it('stops at the start', async () => {
    const { result } = await playing();

    act(() => result.current.skip(-100));

    expect(result.current.cur).toBe(0);
  });

  it('skips from the last place it moved to', async () => {
    const { result } = await playing();

    act(() => result.current.skip(10));
    act(() => result.current.skip(10));

    expect(result.current.cur).toBe(80);
  });

  it('counts a press from the last one while the player still tells the place before', async () => {
    const { result } = await playing();

    act(() => result.current.skip(-10));
    await playFor(60.5);
    act(() => result.current.skip(-10));

    expect(result.current.cur).toBe(40);
  });

  it('goes by the player again when it never went where it was sent', async () => {
    const { result } = await playing();
    act(() => result.current.skip(-10));

    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3000);
    await playFor(63);

    expect(result.current.cur).toBe(63);
  });

  it('goes as far as asked when the length is unknown', async () => {
    player().duration = 0;
    const { result } = renderHook(() => useFixtureEngine(CLIENT, { ...ITEM, durationMs: null }, 0));
    await reachReady();

    act(() => result.current.seekTo(90_000));

    expect(result.current.cur).toBe(90_000);
  });
});

describe('seeking in the copy the server makes', () => {
  it('moves the native clock from where the copy starts', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.seekTo(910));

    expect(log).toEqual(['currentTime=10']);
    expect(result.current.cur).toBe(910);
  });

  it('stays in the copy up to a minute past the playhead', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.seekTo(980));

    expect(log).toEqual(['currentTime=80']);
  });

  it('asks for a new copy further than that', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.seekTo(981));
    await waitFor(() => expect(log).toHaveLength(1));

    expect(log).toEqual(['open hls://itm_1@981']);
  });

  it('asks for a new copy before the place this one starts at', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.seekTo(899));
    await waitFor(() => expect(log).toHaveLength(1));

    expect(log).toEqual(['open hls://itm_1@899']);
  });
});

describe('pressing again while the server makes a new copy', () => {
  it('counts from the place the first press goes to', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.skip(-30));
    act(() => result.current.skip(-10));
    await waitFor(() => expect(log).toHaveLength(1));

    expect(log).toEqual(['open hls://itm_1@880']);
  });

  it('asks for one more copy, though the place is in the one that still plays', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.skip(-30));
    act(() => result.current.skip(20));
    await waitFor(() => expect(log).toHaveLength(1));

    expect(log).toEqual(['open hls://itm_1@910']);
  });

  it('shows that place at once, whatever the copy that still plays tells', async () => {
    const { result } = await onServerCopy();

    act(() => {
      result.current.skip(-30);
      player().emit('timeUpdate', { currentTime: 21, bufferedPosition: 60 });
    });

    expect(result.current.cur).toBe(890);
  });
});

describe('play and pause', () => {
  it('pauses what plays, then plays it again', async () => {
    const { result, log } = await playing();

    act(() => result.current.togglePlay());
    act(() => result.current.togglePlay());

    expect(log).toEqual(['pause', 'play']);
  });

  it('follows the player when it stops by itself', async () => {
    const { result } = await playing();
    act(() => player().emit('playingChange', { isPlaying: true }));
    const before = result.current.playing;

    act(() => player().emit('playingChange', { isPlaying: false }));

    expect(before).toBe(true);
    expect(result.current.playing).toBe(false);
  });

  it('plays at the speed asked for', async () => {
    const { result, log } = await playing();

    act(() => result.current.setRate(1.5));

    expect(log).toEqual(['playbackRate=1.5']);
    expect(result.current.rate).toBe(1.5);
  });
});

describe('choosing the sound of a download', () => {
  it('switches in place, with no reload', async () => {
    player().availableAudioTracks = [french, english];
    const { result, log } = await playing(FILE);

    act(() => result.current.setAudio(1));

    expect(log).toEqual(['audioTrack=en']);
    expect(result.current.audioIndex).toBe(1);
  });

  it('ignores a track the file does not hold', async () => {
    player().availableAudioTracks = [french];
    const { result, log } = await playing(FILE);

    act(() => result.current.setAudio(4));

    expect(log).toEqual([]);
    expect(result.current.audioIndex).toBe(0);
  });

  it('has no volume filter', async () => {
    const { result, log } = await playing(FILE);

    act(() => result.current.setFilter('night'));

    expect(log).toEqual([]);
    expect(result.current.filter).toBe('off');
  });
});

describe('choosing the sound of a stream', () => {
  it('leaves the file for the server copy, at the same place', async () => {
    const { result, log } = await playing();

    act(() => result.current.setAudio(1));
    await waitFor(() => expect(result.current.mode).toBe('master'));

    expect(log).toEqual(['open hls://itm_1@60']);
    expect(result.current.audioIndex).toBe(1);
  });

  it('does nothing for the track the server copy already plays', async () => {
    const { result, log } = await onServerCopy();

    act(() => result.current.setAudio(1));

    expect(log).toEqual([]);
  });

  it('takes the server copy for a volume filter and the file back without it', async () => {
    const { result, log } = await playing();
    act(() => result.current.setFilter('night'));
    await waitFor(() => expect(result.current.mode).toBe('master'));

    act(() => result.current.setFilter('off'));
    await waitFor(() => expect(result.current.mode).toBe('direct'));

    expect(log).toEqual(['open hls://itm_1@60', 'open stream://itm_1', 'currentTime=900']);
    expect(result.current.filter).toBe('off');
  });

  it('does nothing for the filter already on', async () => {
    const { result, log } = await playing();

    act(() => result.current.setFilter('off'));

    expect(log).toEqual([]);
  });

  it('keeps the server copy without a filter while another track plays', async () => {
    const { result, log } = await onServerCopy();
    act(() => result.current.setFilter('standard'));
    await waitFor(() => expect(log).toHaveLength(1));

    act(() => result.current.setFilter('off'));
    await waitFor(() => expect(log).toHaveLength(2));

    expect(result.current.mode).toBe('master');
  });
});

describe('choosing the quality of a stream', () => {
  it('takes the server copy for a smaller picture and the file back for its own', async () => {
    const { result, log } = await playing();
    act(() => result.current.setQuality('720p'));
    await waitFor(() => expect(result.current.mode).toBe('master'));
    const smaller = result.current.quality;

    act(() => result.current.setQuality('auto'));
    await waitFor(() => expect(result.current.mode).toBe('direct'));

    expect(log).toEqual(['open hls://itm_1@60', 'open stream://itm_1', 'currentTime=900']);
    expect([smaller, result.current.quality]).toEqual(['720p', 'auto']);
  });

  it('keeps the smaller picture when a volume filter is taken off', async () => {
    const { result, log } = await playing();
    act(() => result.current.setQuality('720p'));
    act(() => result.current.setFilter('night'));
    act(() => result.current.setFilter('off'));

    await waitFor(() => expect(log.at(-1)).toBe('open hls://itm_1@60'));

    expect(result.current.mode).toBe('master');
  });

  it('does nothing for the quality already on', async () => {
    const { result, log } = await playing();

    act(() => result.current.setQuality('auto'));

    expect(log).toEqual([]);
  });

  it('has none but its own for a download', async () => {
    const { result, log } = await playing(FILE);

    act(() => result.current.setQuality('720p'));

    expect(log).toEqual([]);
    expect(result.current.quality).toBe('auto');
  });
});

describe('shutting the engine down', () => {
  it('silences the player before it lets the source go', async () => {
    const { result, log } = await playing();

    await act(async () => result.current.shutdown());

    expect(log).toEqual([
      'muted=true',
      'staysActiveInBackground=false',
      'showNowPlayingNotification=false',
      'pause',
      'open null',
    ]);
  });

  it('happens once, however many exits ask for it', async () => {
    const { result, log } = await playing();
    await act(async () => result.current.shutdown());
    log.length = 0;

    await act(async () => result.current.shutdown());

    expect(log).toEqual([]);
  });

  it('lets the source go even when the native player is already released', async () => {
    const { result } = open();
    await reachReady();
    player().pause.mockImplementation(() => {
      throw new Error('released');
    });
    player().replaceAsync.mockRejectedValue(new Error('released'));

    await act(async () => result.current.shutdown());

    expect(player().replaceAsync).toHaveBeenLastCalledWith(null);
  });
});
