import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { bilingual, movie } from '#tv/shared/playback/engine.fixture';
import type { EngineOptions } from './base-engine';
import { holdMasterStarts, listenersInto, read, recordedInto } from './engine-journal.fixture';
import { ExpoVideoEngine } from './expo-video-engine';
import { FakeVideoPlayer } from './expo-video.fixture';

const H = vi.hoisted(() => ({ create: (_source: { uri: string }): object => ({}) }));

vi.mock('expo-video', () => ({
  createVideoPlayer: (source: { uri: string }) => H.create(source),
}));

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const client = fakeClient({
  media: {
    streamUrl: () => 'file',
    hlsMasterUrl: (...[, , startSec, audio, declared]) =>
      `master@${startSec}#${audio}${declared?.filter ?? ''}${declared?.louder ? 'louder' : ''}`,
  },
});

const LISTENING = [
  'addListener("timeUpdate")',
  'addListener("playingChange")',
  'addListener("statusChange")',
  'addListener("playToEnd")',
  'addListener("availableAudioTracksChange")',
];

const SET_UP = [
  'timeUpdateEventInterval = 0.25',
  'preservesPitch = true',
  expect.stringContaining('bufferOptions = {'),
  'volume = 1',
  ...LISTENING,
  'onSurfaceChange',
];

const starts = holdMasterStarts();

function opened(over: Partial<EngineOptions>) {
  const journal: string[] = [];
  const made: FakeVideoPlayer[] = [];
  H.create = (source) => {
    journal.push(`createVideoPlayer ${source.uri}`);
    const player = new FakeVideoPlayer(source.uri);
    player.availableAudioTracks = [
      { id: 'a', language: 'en' },
      { id: 'b', language: 'fr' },
    ];
    made.push(player);
    return recordedInto(journal, player);
  };
  const engine = new ExpoVideoEngine({
    client,
    item: bilingual(movie('m1')),
    durationSec: 360,
    initialRendition: 1,
    startSec: 0,
    direct: true,
    listeners: listenersInto(journal),
    ...over,
  });
  const emit = (event: string, payload: unknown = {}) => made.at(-1)?.emit(event, payload);
  return { engine, journal, made, emit };
}

function playing(over: Partial<EngineOptions>) {
  const player = opened(over);
  player.emit('statusChange', { status: 'readyToPlay' });
  player.emit('playingChange', { isPlaying: true });
  read(player.journal);
  return player;
}

describe('ExpoVideoEngine calls while opening', () => {
  it('sets a file up, hands its picture to the surface, then plays it from the resume point', () => {
    const { journal } = opened({ startSec: 30 });

    expect(read(journal)).toEqual([
      'createVideoPlayer file',
      ...SET_UP,
      'currentTime = 30',
      'play()',
    ]);
  });

  it('picks the soundtrack before it says the file is ready', () => {
    const { journal, emit } = opened({ startSec: 30 });
    read(journal);

    emit('statusChange', { status: 'loading' });
    emit('statusChange', { status: 'readyToPlay' });
    emit('playingChange', { isPlaying: true });

    expect(read(journal)).toEqual([
      'onWaiting',
      'audioTrack = {"id":"b","language":"fr"}',
      'onPlaying',
      'onReady',
      'playbackRate = 1',
      'onPlay',
    ]);
  });

  it('plays an anchored master at once and moves its clock when the server names its start', async () => {
    const { engine, journal, emit } = opened({ direct: false, startSec: 100 });

    expect(read(journal)).toEqual(['createVideoPlayer master@100#1', ...SET_UP, 'play()']);
    await starts.answer('96');
    expect(read(journal)).toEqual(['onTime 96']);
    emit('statusChange', { status: 'readyToPlay' });
    expect(read(journal)).toEqual(['onPlaying', 'onReady']);
    expect(engine.position()).toBe(96);
  });

  it('stops and frees the player at once when closed while the server is asked', async () => {
    const { engine, journal } = opened({ direct: false, startSec: 100 });
    read(journal);

    engine.destroy();
    await starts.answer('96');

    expect(read(journal)).toEqual(['pause()', 'release()']);
  });
});

describe('ExpoVideoEngine calls for a sound mode', () => {
  it('opens a file as the master that plays the mode, where the viewer left it', () => {
    const { journal } = opened({ audioFilter: 'night', startSec: 30 });

    expect(read(journal)).toEqual(['createVideoPlayer master@30#1night', ...SET_UP, 'play()']);
  });

  it('moves a playing file onto that master, in the same player', () => {
    const { engine, journal } = playing({});

    engine.setAudioFilter('boost');

    expect(read(journal)).toEqual(['onWaiting', 'replace({"uri":"master@0#1louder"})', 'play()']);
  });

  it('goes back to the file once the mode is off', () => {
    const { engine, journal } = playing({ audioFilter: 'night' });

    engine.setAudioFilter('off');

    expect(read(journal)).toEqual(['onWaiting', 'replace({"uri":"file"})', 'play()']);
  });

  it('plays the file without the mode when the server cannot make it', () => {
    const { journal, emit } = opened({ audioFilter: 'night' });
    read(journal);

    emit('statusChange', { status: 'error' });

    expect(read(journal)).toEqual([
      'onAudioFilterUnavailable',
      'onWaiting',
      'replace({"uri":"file"})',
      'play()',
    ]);
  });
});

describe('ExpoVideoEngine calls when the server stops making a sound mode', () => {
  it('tries again, then plays the file without the mode', () => {
    const { engine, journal, emit } = playing({});
    engine.setAudioFilter('night');
    read(journal);

    emit('statusChange', { status: 'error' });
    emit('statusChange', { status: 'error' });
    expect(read(journal)).toEqual([
      'replace({"uri":"master@0#1night"})',
      'play()',
      'replace({"uri":"master@0#1night"})',
      'play()',
    ]);
    emit('statusChange', { status: 'error' });

    expect(read(journal)).toEqual([
      'onAudioFilterUnavailable',
      'onWaiting',
      'replace({"uri":"file"})',
      'play()',
    ]);
  });
});

describe('ExpoVideoEngine calls while playing', () => {
  it('pauses and plays the player, and reports only what the player answers', () => {
    const { engine, journal, emit } = playing({});

    engine.pause();
    expect(read(journal)).toEqual(['pause()']);
    emit('playingChange', { isPlaying: false });
    expect(read(journal)).toEqual(['onPause']);
    engine.play();
    expect(read(journal)).toEqual(['play()']);
  });

  it('seeks in the file and reports the second at once', () => {
    const { engine, journal } = playing({});

    engine.seekTo(200);

    expect(read(journal)).toEqual(['currentTime = 200', 'onTime 200']);
  });

  it('seeks inside the running master on its own clock', () => {
    const { engine, journal } = playing({ direct: false });

    engine.seekTo(60);

    expect(read(journal)).toEqual(['currentTime = 60', 'onTime 60']);
  });

  it('points the same player at a master further on, and holds the clock until it answers', async () => {
    const { engine, journal, emit } = playing({ direct: false });

    engine.seekTo(300);
    expect(read(journal)).toEqual(['replace({"uri":"master@300#1"})', 'play()']);
    emit('timeUpdate', { currentTime: 12, bufferedPosition: 20 });
    expect(read(journal)).toEqual([]);
    await starts.answer('298');
    expect(read(journal)).toEqual(['onTime 298']);
    emit('statusChange', { status: 'readyToPlay' });
    emit('timeUpdate', { currentTime: 2, bufferedPosition: 20 });

    expect(read(journal)).toEqual(['onPlaying', 'onReady', 'onTime 300', 'onBuffered 318']);
  });

  it('pauses a player that takes no new source, opens another, and frees the first a second later', () => {
    vi.useFakeTimers();
    const { engine, journal, made } = playing({ direct: false });
    const [first] = made;
    if (first) {
      first.replaceThrows = true;
    }

    engine.seekTo(300);
    expect(read(journal)).toEqual([
      'replace({"uri":"master@300#1"})',
      'pause()',
      'createVideoPlayer master@300#1',
      ...SET_UP,
      'play()',
    ]);
    vi.advanceTimersByTime(999);
    expect(read(journal)).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(read(journal)).toEqual(['release()']);
  });

  it('reports the time, then a new length, then what is buffered', () => {
    const { journal, made, emit } = playing({});
    const [player] = made;
    if (player) {
      player.duration = 400;
    }

    emit('timeUpdate', { currentTime: 12, bufferedPosition: 20 });

    expect(read(journal)).toEqual(['onTime 12', 'onDuration 400', 'onBuffered 20']);
  });

  it('starts a file again from its beginning once it has ended', () => {
    const { engine, journal, emit } = playing({});

    emit('playToEnd');
    engine.play();

    expect(read(journal)).toEqual(['onEnded', 'replay()', 'play()']);
  });

  it('seeks a master back to its beginning once it has ended', () => {
    const { engine, journal, emit } = playing({ direct: false });

    emit('playToEnd');
    engine.play();

    expect(read(journal)).toEqual(['onEnded', 'currentTime = 0', 'onTime 0', 'play()']);
  });

  it('switches the soundtrack of a file in place, and points at another master for it', () => {
    const file = playing({});
    file.engine.setAudioRendition(0);
    expect(read(file.journal)).toEqual(['audioTrack = {"id":"a","language":"en"}']);

    const master = playing({ direct: false });
    master.engine.setAudioRendition(0);
    expect(read(master.journal)).toEqual(['replace({"uri":"master@0#0"})', 'play()']);
  });
});

describe('ExpoVideoEngine calls after an error', () => {
  it('goes from a file it never played to the master once, then says it failed', async () => {
    const { journal, emit } = opened({});
    emit('timeUpdate', { currentTime: 20 });
    read(journal);

    emit('statusChange', { status: 'error' });
    await starts.answer('18');
    expect(read(journal)).toEqual([
      'onWaiting',
      'replace({"uri":"master@20#1"})',
      'play()',
      'onTime 18',
    ]);
    emit('statusChange', { status: 'error' });

    expect(read(journal)).toEqual(['onError']);
  });

  it('points a master that broke after it had played at a new one', async () => {
    const { journal, emit } = playing({ direct: false });
    emit('timeUpdate', { currentTime: 20 });
    read(journal);

    emit('statusChange', { status: 'error' });
    await starts.answer('18');

    expect(read(journal)).toEqual(['replace({"uri":"master@20#1"})', 'play()', 'onTime 18']);
  });
});

describe('ExpoVideoEngine calls after it was closed', () => {
  it('opens no player for a source that is asked for late', () => {
    const { engine, journal } = playing({});
    engine.destroy();
    read(journal);

    engine.restart(40);

    expect(read(journal).filter((line) => line.startsWith('createVideoPlayer'))).toEqual([]);
  });
});
