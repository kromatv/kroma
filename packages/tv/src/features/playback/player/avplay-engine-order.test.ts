// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AvplayApi, AvplayListeners } from '#tv/shared/playback/engine';
import { bilingual, movie } from '#tv/shared/playback/engine.fixture';
import { AvplayEngine } from './avplay-engine';
import type { EngineOptions } from './base-engine';
import { heldMasterStarts, listenersInto, read, recordedInto } from './engine-journal.fixture';

const client = fakeClient({
  media: {
    streamUrl: () => 'file',
    hlsMasterUrl: (...[, , startSec, audio, declared]) =>
      `master@${startSec}#${audio}${declared?.filter ?? ''}`,
  },
});

const OPENING = (url: string) => [
  `open("${url}")`,
  'setDisplayRect(0, 0, 1920, 1080)',
  'setStreamingProperty("ADAPTIVE_INFO", "STARTBITRATE=HIGHEST|SKIPBITRATE=LOWEST")',
  'setListener({})',
  'prepareAsync()',
];

const refuses = () => {
  throw new Error('InvalidStateError');
};

let starts = heldMasterStarts();

function fakeApi() {
  const on: AvplayListeners = {};
  const said = { prepared: vi.fn(), refused: vi.fn(), landed: vi.fn(), on };
  const api: AvplayApi = {
    open: () => undefined,
    close: () => undefined,
    prepareAsync: (onSuccess, onError) => {
      said.prepared.mockImplementation(onSuccess);
      said.refused.mockImplementation(onError);
    },
    play: () => undefined,
    pause: () => undefined,
    stop: () => undefined,
    seekTo: (_ms, onSuccess) => {
      said.landed.mockImplementation(() => onSuccess?.());
    },
    getCurrentTime: () => 0,
    getDuration: () => 360_000,
    getState: () => 'PLAYING',
    setDisplayRect: () => undefined,
    setStreamingProperty: () => undefined,
    getTotalTrackInfo: () => [
      { index: 1, type: 'AUDIO' },
      { index: 2, type: 'AUDIO' },
    ],
    setSelectTrack: () => undefined,
    setSilentSubtitle: () => undefined,
    suspend: () => undefined,
    restore: () => undefined,
    setListener: (listeners) => {
      said.on = listeners;
    },
  };
  return { api, said };
}

function opened(over: Partial<EngineOptions>) {
  const journal: string[] = [];
  const { api, said } = fakeApi();
  vi.stubGlobal('webapis', { avplay: recordedInto(journal, api) });
  const engine = new AvplayEngine({
    client,
    item: bilingual(movie('m1')),
    durationSec: 360,
    initialRendition: 1,
    startSec: 0,
    direct: true,
    listeners: listenersInto(journal),
    ...over,
  });
  return { engine, journal, said, api };
}

function playing(over: Partial<EngineOptions>) {
  const player = opened(over);
  player.said.prepared();
  player.engine.play();
  read(player.journal);
  return player;
}

beforeEach(() => {
  starts = heldMasterStarts();
  vi.stubGlobal('fetch', starts.fetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AvplayEngine calls while opening', () => {
  it('opens a file, lands on the resume point, picks the soundtrack, then says it is ready', () => {
    const { engine, journal, said } = opened({ startSec: 30 });

    expect(read(journal)).toEqual(OPENING('file'));
    said.prepared();
    expect(read(journal)).toEqual([
      'setSilentSubtitle(true)',
      'getDuration()',
      'seekTo(30000)',
      'getTotalTrackInfo()',
      'setSelectTrack("AUDIO", 2)',
      'onDuration 360',
      'onReady',
    ]);
    engine.play();
    expect(read(journal)).toEqual(['play()', 'setSilentSubtitle(true)', 'onPlay']);
  });

  it('opens an anchored master only once the server has named its start', async () => {
    const { engine, journal, said } = opened({ direct: false, startSec: 100 });

    expect(read(journal)).toEqual([]);
    await starts.answer('96');
    expect(read(journal)).toEqual(OPENING('master@100#1'));
    said.prepared();
    expect(read(journal)).toEqual([
      'setSilentSubtitle(true)',
      'getCurrentTime()',
      'onDuration 360',
      'onReady',
    ]);
    expect(engine.position()).toBe(96);
  });

  it('opens a master at the top of the film at once', () => {
    const { journal } = opened({ direct: false });

    expect(read(journal)).toEqual(OPENING('master@0#1'));
  });

  it('never opens a master whose engine was closed while the server was asked', async () => {
    const { engine, journal } = opened({ direct: false, startSec: 100 });

    engine.destroy();
    await starts.answer('96');

    expect(read(journal)).toEqual(['stop()', 'close()']);
  });

  it('says nothing of a file that is prepared after the engine was closed', () => {
    const { engine, journal, said } = opened({ startSec: 30 });
    read(journal);

    engine.destroy();
    said.prepared();

    expect(read(journal)).toEqual(['stop()', 'close()']);
  });
});

describe('AvplayEngine calls while playing', () => {
  it('pauses the player before it says so', () => {
    const { engine, journal } = playing({});

    engine.pause();

    expect(read(journal)).toEqual(['pause()', 'onPause']);
  });

  it('seeks in the file and reports the second once the player has landed', () => {
    const { engine, journal, said } = playing({});

    engine.seekTo(200);
    expect(read(journal)).toEqual(['seekTo(200000)']);
    said.landed();
    expect(read(journal)).toEqual(['onTime 200']);
  });

  it('lets go of the player before it opens a master further on, then plays by itself', async () => {
    const { engine, journal, said } = playing({ direct: false });

    engine.seekTo(300);
    expect(read(journal)).toEqual(['stop()', 'close()']);
    await starts.answer('298');
    expect(read(journal)).toEqual(OPENING('master@300#1'));
    said.prepared();
    expect(read(journal)).toEqual([
      'setSilentSubtitle(true)',
      'getCurrentTime()',
      'onDuration 360',
      'onReady',
      'play()',
      'setSilentSubtitle(true)',
      'onPlay',
    ]);
  });

  it('stays paused after a master is opened further on for a paused film', async () => {
    const { engine, journal, said } = playing({ direct: false });
    engine.pause();

    engine.seekTo(300);
    await starts.answer('298');
    read(journal);
    said.prepared();

    expect(read(journal)).toEqual([
      'setSilentSubtitle(true)',
      'getCurrentTime()',
      'onDuration 360',
      'onReady',
    ]);
  });

  it('seeks inside the running master without letting go of the player', () => {
    const { engine, journal } = playing({ direct: false });

    engine.seekTo(60);

    expect(read(journal)).toEqual(['seekTo(60000)']);
  });

  it('switches the soundtrack of a file in place', () => {
    const { engine, journal } = playing({});

    engine.setAudioRendition(0);

    expect(read(journal)).toEqual(['getTotalTrackInfo()', 'setSelectTrack("AUDIO", 1)']);
  });

  it('reopens a master for another soundtrack', async () => {
    const { engine, journal, said } = playing({ direct: false });
    said.on.oncurrentplaytime?.(20_000);
    said.landed();
    said.on.oncurrentplaytime?.(20_000);
    read(journal);

    engine.setAudioRendition(0);
    await starts.answer('18');

    expect(read(journal)).toEqual(['stop()', 'close()', ...OPENING('master@20#0')]);
  });

  it('moves a file onto the filtered master, and says it is waiting first', async () => {
    const { engine, journal, said } = playing({});
    said.on.oncurrentplaytime?.(20_000);
    read(journal);

    engine.setAudioFilter('night');
    await starts.answer('18');

    expect(read(journal)).toEqual([
      'onWaiting',
      'stop()',
      'close()',
      ...OPENING('master@20#1night'),
    ]);
  });

  it('opens a file as a filtered master where a filter was already on', async () => {
    const { journal } = opened({ audioFilter: 'night', startSec: 30 });

    expect(read(journal)).toEqual([]);
    await starts.answer('28');

    expect(read(journal)).toEqual(OPENING('master@30#1night'));
  });

  it('tells the end, buffering and the picture coming back as the player does', () => {
    const { journal, said } = playing({});

    said.on.onbufferingstart?.();
    said.on.onbufferingcomplete?.();
    said.on.onstreamcompleted?.();

    expect(read(journal)).toEqual(['onWaiting', 'onPlaying', 'onEnded']);
  });

  it('gives the plane back to a hidden page and takes it again where the film was', () => {
    const { journal, said } = playing({});
    said.on.oncurrentplaytime?.(20_000);
    read(journal);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    document.dispatchEvent(new Event('visibilitychange'));
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    visibility.mockRestore();

    expect(read(journal)).toEqual(['suspend()', 'restore("file", 20000, "PLAYING")']);
  });
});

describe('AvplayEngine in the parts a television sees least', () => {
  it('goes back to the file when the filter is turned off', async () => {
    const { engine, journal, said } = playing({});
    engine.setAudioFilter('night');
    await starts.answer('0');
    said.prepared();
    read(journal);

    engine.setAudioFilter('off');

    expect(read(journal)).toEqual(['onWaiting', 'stop()', 'close()', ...OPENING('file')]);
  });

  it('stays on the filtered master when one filter is changed for another', async () => {
    const { engine, journal, said } = playing({});
    engine.setAudioFilter('night');
    await starts.answer('0');
    said.prepared();
    read(journal);

    engine.setAudioFilter('standard');

    expect(read(journal)).toContain('open("master@0#1standard")');
  });

  it('stays on the master a title needs when the filter is turned off', async () => {
    const { engine, journal, said } = playing({ direct: false });
    engine.setAudioFilter('night');
    await starts.answer('0');
    said.prepared();
    read(journal);

    engine.setAudioFilter('off');

    expect(read(journal)).toEqual(['onWaiting', 'stop()', 'close()', ...OPENING('master@0#1')]);
  });

  it('takes a master back on the clock of the master', async () => {
    const { journal, said } = opened({ direct: false, startSec: 100 });
    await starts.answer('96');
    said.prepared();
    said.on.oncurrentplaytime?.(500);
    said.on.oncurrentplaytime?.(4000);
    read(journal);

    document.dispatchEvent(new Event('visibilitychange'));

    expect(read(journal)).toEqual(['restore("master@96#1", 4000, "PLAYING")']);
  });

  it('keeps the length of the catalog when the player knows none', () => {
    const { journal, said, api } = opened({ startSec: 30 });
    api.getDuration = () => 0;
    read(journal);

    said.prepared();

    expect(read(journal)).toContain('onDuration 360');
  });

  it('stands on the resume point as soon as the file is prepared', () => {
    const { engine, said } = opened({ startSec: 30 });

    said.prepared();

    expect(engine.position()).toBe(30);
  });

  it.each([
    ['left edge', { x: 0.5, y: 0, w: 1, h: 1 }, '960, 0, 1920, 1080'],
    ['top edge', { x: 0, y: 0.5, w: 1, h: 1 }, '0, 540, 1920, 1080'],
    ['width', { x: 0, y: 0, w: 0.5, h: 1 }, '0, 0, 960, 1080'],
    ['height', { x: 0, y: 0, w: 1, h: 0.5 }, '0, 0, 1920, 540'],
  ])('moves the plane when only its %s changes, and only once', (_side, rect, asked) => {
    const { engine, journal } = playing({});

    engine.setRect(rect);
    engine.setRect({ ...rect });

    expect(read(journal)).toEqual([`setDisplayRect(${asked})`]);
  });

  it('is at the top of a master up to its first second', () => {
    const { journal, said } = playing({ direct: false });

    said.on.oncurrentplaytime?.(1000);

    expect(read(journal).filter((line) => line.startsWith('seekTo'))).toEqual([]);
  });
});

describe('AvplayEngine calls after an error', () => {
  it('goes from the file to the master once, then says it failed', async () => {
    const { journal, said } = playing({});
    said.on.oncurrentplaytime?.(20_000);
    read(journal);

    said.on.onerror?.('gone');
    await starts.answer('18');
    expect(read(journal)).toEqual(['onWaiting', 'stop()', 'close()', ...OPENING('master@20#1')]);
    said.refused();
    expect(read(journal)).toEqual(['onError']);
  });

  it('drops the filter and plays the file when the filtered master fails', async () => {
    const { journal, said } = opened({ audioFilter: 'night', startSec: 30 });
    await starts.answer('28');
    read(journal);

    said.refused();
    expect(read(journal)).toEqual([
      'onAudioFilterUnavailable',
      'onWaiting',
      'stop()',
      'close()',
      ...OPENING('file'),
    ]);
    said.prepared();
    expect(read(journal)).toEqual([
      'setSilentSubtitle(true)',
      'getDuration()',
      'seekTo(28000)',
      'getTotalTrackInfo()',
      'setSelectTrack("AUDIO", 2)',
      'onDuration 360',
      'onReady',
      'play()',
      'setSilentSubtitle(true)',
      'onPlay',
    ]);
  });
});

describe('AvplayEngine on a player that refuses a call', () => {
  it('says neither that it plays nor that it is paused', () => {
    const { engine, journal, api } = opened({});
    api.play = refuses;
    api.pause = refuses;
    read(journal);

    engine.play();
    engine.pause();

    expect(read(journal)).toEqual(['play()', 'pause()']);
  });

  it('opens a master at its start when the clock cannot be read', () => {
    const { engine, said, api } = opened({ direct: false });
    api.getCurrentTime = refuses;

    said.prepared();

    expect(engine.position()).toBe(0);
  });

  it.each<[string, AvplayApi['seekTo']]>([
    ['by throwing', refuses],
    ['by answering', (_ms, _landed, refused) => refused?.('InvalidValuesError')],
  ])('tries the top of a master again after a seek there was refused %s', (_how, seekTo) => {
    const { journal, said, api } = playing({ direct: false });
    api.seekTo = seekTo;

    said.on.oncurrentplaytime?.(90_000);
    said.on.oncurrentplaytime?.(90_500);

    expect(read(journal).filter((line) => line.startsWith('seekTo'))).toEqual([
      'seekTo(0)',
      'seekTo(0)',
    ]);
  });

  it('names its plane and its box for the debug panel', () => {
    const { engine } = opened({});

    engine.setRect({ x: 0.5, y: 0.25, w: 0.5, h: 0.5 });

    expect(engine.debugRows()).toEqual([
      { label: 'Plane', value: 'AVPlay' },
      { label: 'Display rect', value: '960,270 960×540' },
    ]);
  });
});
