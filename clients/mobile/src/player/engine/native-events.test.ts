// @vitest-environment jsdom

import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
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

const opened = () => waitFor(() => expect(player().replaceAsync).toHaveBeenCalled());

const ends = (at: number) => {
  player().currentTime = at;
  act(() => player().emit('playToEnd', {}));
};

describe('opening a title', () => {
  it('goes to its place before it plays', async () => {
    const log = nativeLog(player());
    const { result } = open(300);
    await opened();

    await reachReady();

    expect(log).toEqual([
      'staysActiveInBackground=true',
      'showNowPlayingNotification=true',
      'open stream://itm_1',
      'currentTime=300',
      'play',
    ]);
    expect(result.current.cur).toBe(300);
    expect(result.current.ready).toBe(true);
    expect(result.current.waiting).toBe(false);
  });

  it('asks for its place while the file opens', async () => {
    const log = nativeLog(player());
    const { result } = open(300);

    await waitFor(() => expect(log.at(-1)).toBe('currentTime=300'));

    expect(result.current.ready).toBe(false);
    expect(player().play).not.toHaveBeenCalled();
  });

  it('asks for its place once more when the player dropped it', async () => {
    const log = nativeLog(player());
    open(300);
    await waitFor(() => expect(log.at(-1)).toBe('currentTime=300'));
    player().currentTime = 0;
    log.length = 0;

    await reachReady();

    expect(log).toEqual(['currentTime=300', 'play']);
  });

  it('leaves a player alone that has gone half a second in', async () => {
    const log = nativeLog(player());
    open(300);
    await waitFor(() => expect(log.at(-1)).toBe('currentTime=300'));
    player().currentTime = 0.5;
    log.length = 0;

    await reachReady();

    expect(log).toEqual(['play']);
  });

  it('asks for nothing when it starts from the beginning', async () => {
    const log = nativeLog(player());
    open();
    await opened();

    await reachReady();

    expect(log.slice(-2)).toEqual(['open stream://itm_1', 'play']);
  });

  it('plays once, however often the player says it is ready', async () => {
    const log = nativeLog(player());
    open(300);
    await opened();
    await reachReady();
    log.length = 0;

    await reachReady();

    expect(log).toEqual([]);
  });

  it('is not ready while the player has nothing to play', async () => {
    const { result } = open();
    await opened();

    act(() => player().emit('statusChange', { status: 'idle' }));

    expect(result.current.ready).toBe(false);
  });

  it('opens the server copy when it starts on another track', async () => {
    const log = nativeLog(player());
    const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 600, undefined, 2));

    await waitFor(() => expect(log).toContain('open hls://itm_1@600'));

    expect(result.current.mode).toBe('master');
    expect(result.current.audioIndex).toBe(2);
    expect(result.current.cur).toBe(900);
  });

  it('opens the server copy when it starts with a subtitle', async () => {
    const log = nativeLog(player());
    renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, undefined, 0, '3'));

    await waitFor(() => expect(log).toContain('open hls://itm_1@0'));

    expect(log).not.toContain('open stream://itm_1');
  });

  it('opens a download from its file, whatever track or subtitle is asked for', async () => {
    const log = nativeLog(player());
    const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, FILE, 1, '3'));

    await opened();

    expect(log).toContain(`open ${FILE}`);
    expect(result.current.offline).toBe(true);
  });

  it('takes the length the file tells over the one the server knew', async () => {
    const { result } = open();
    const before = result.current.dur;
    player().duration = 7190;

    await reachReady();

    expect(before).toBe(7200);
    expect(result.current.dur).toBe(7190);
  });

  it('names an episode and its series on the lock screen', async () => {
    const episode = { ...ITEM, title: 'Pilot', metadata: null, showTitle: 'The Office' };

    renderHook(() => useFixtureEngine(CLIENT, episode, 0));
    await opened();

    expect(player().replaceAsync).toHaveBeenCalledWith({
      uri: 'stream://itm_1',
      metadata: { title: 'Pilot', artist: 'The Office', artwork: undefined },
    });
  });
});

describe('the end of a title', () => {
  it('counts once the clock is near the end', async () => {
    const { result } = open();
    await reachReady();
    await playFor(7198);

    ends(7198);

    expect(result.current.endedNonce).toBe(1);
  });

  it('counts each time it is reached', async () => {
    const { result } = open();
    await reachReady();
    await playFor(7198);

    ends(7198);
    ends(7195);

    expect(result.current.endedNonce).toBe(2);
  });

  it('does not count before the source has played', async () => {
    const { result } = open();
    await reachReady();

    ends(7198);

    expect(result.current.endedNonce).toBe(0);
  });

  it('does not count away from the end', async () => {
    const { result } = open();
    await reachReady();
    await playFor(60);

    ends(7194);

    expect(result.current.endedNonce).toBe(0);
  });

  it('counts when the player cannot tell the length', async () => {
    const { result } = open();
    await reachReady();
    await playFor(60);
    player().duration = Number.NaN;

    ends(60);

    expect(result.current.endedNonce).toBe(1);
  });
});

describe('an engine that gave up on a download', () => {
  it('ignores whatever the player still reports', async () => {
    player().availableAudioTracks = [french, english];
    const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, FILE));
    await reachReady();
    await playFor(60);
    act(() => player().emit('statusChange', { status: 'error', error: new Error('no decoder') }));
    const before = { ...result.current };

    act(() => {
      player().emit('statusChange', { status: 'loading' });
      player().emit('timeUpdate', { currentTime: 90, bufferedPosition: 95 });
      player().emit('playingChange', { isPlaying: true });
      player().emit('playToEnd', {});
      player().emit('availableAudioTracksChange', { availableAudioTracks: [] });
      player().emit('audioTrackChange', { audioTrack: english });
    });

    expect({ ...result.current }).toEqual(before);
  });
});
