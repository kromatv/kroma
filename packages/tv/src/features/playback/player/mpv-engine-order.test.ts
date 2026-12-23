import { fakeClient } from '@kromatv/client/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import type { EngineOptions } from './base-engine';
import { heldMasterStarts, listenersInto, read } from './engine-journal.fixture';
import { MpvEngine } from './mpv-engine';

const client = fakeClient({
  media: {
    streamUrl: () => 'file',
    hlsMasterUrl: (...[, , startSec, audio]) => `master@${startSec}#${audio}`,
  },
});

const EVENTS = ['property', 'file-loaded', 'end-file', 'error', 'exited'];
const TRACKS = [
  { id: 1, type: 'video' },
  { id: 3, type: 'audio' },
  { id: 4, type: 'audio' },
];

let starts = heldMasterStarts();
const settled = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

function fakeShell(journal: string[]) {
  const heard = new Map<string, (event: { payload: unknown }) => void>();
  const bridge = {
    core: {
      invoke: (cmd: string, args?: Record<string, unknown>) => {
        journal.push(args ? `${cmd} ${JSON.stringify(Object.values(args).flat())}` : cmd);
        return Promise.resolve(cmd === 'mpv_status' ? 'ok' : undefined);
      },
    },
    event: {
      listen: (event: string, on: (event: { payload: unknown }) => void) => {
        journal.push(`listen ${event}`);
        heard.set(event, on);
        return Promise.resolve(() => {
          journal.push(`unlisten ${event}`);
        });
      },
    },
  };
  const emit = (event: string, payload: unknown = null) =>
    heard.get(`mpv://${event}`)?.({ payload });
  const property = (name: string, data: unknown) => emit('property', { name, data });
  return { bridge, emit, property };
}

async function opened(over: Partial<EngineOptions>) {
  const journal: string[] = [];
  const { bridge, emit, property } = fakeShell(journal);
  vi.stubGlobal('__TAURI__', bridge);
  const engine = new MpvEngine({
    client,
    item: movie('m1'),
    durationSec: 360,
    initialRendition: 1,
    startSec: 0,
    direct: true,
    listeners: listenersInto(journal),
    ...over,
  });
  engine.start();
  await settled();
  return { engine, journal, emit, property };
}

async function playing(over: Partial<EngineOptions>) {
  const player = await opened(over);
  player.emit('file-loaded');
  player.property('track-list', TRACKS);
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

describe('MpvEngine commands while opening', () => {
  it('listens to the shell, opens the file at the resume point, then asks if mpv is alive', async () => {
    const { journal } = await opened({ startSec: 30 });

    expect(read(journal)).toEqual([
      ...EVENTS.map((event) => `listen mpv://${event}`),
      'mpv_load ["file",30]',
      'mpv_status',
    ]);
  });

  it('seeks, picks the soundtrack and sets the filter before it says the file is ready', async () => {
    const { engine, journal, emit } = await opened({ startSec: 30, audioFilter: 'boost' });
    read(journal);

    emit('file-loaded');
    expect(read(journal)).toEqual([
      'mpv_command ["seek",30,"absolute"]',
      'mpv_command ["set_property","aid",2]',
      'mpv_command ["set_property","af","lavfi=[volume=1.75]"]',
      'onDuration 360',
      'onReady',
    ]);
    engine.play();
    expect(read(journal)).toEqual(['mpv_command ["set_property","pause",false]', 'onPlay']);
  });

  it('opens an anchored master only once the server has named its start', async () => {
    const { engine, journal, emit } = await opened({ direct: false, startSec: 100 });

    expect(read(journal)).not.toContain('mpv_load ["master@100#1",0]');
    await starts.answer('96');
    expect(read(journal)).toEqual(['mpv_load ["master@100#1",0]']);
    emit('file-loaded');
    expect(read(journal)).toEqual([
      'mpv_command ["set_property","af",""]',
      'onDuration 360',
      'onReady',
    ]);
    expect(engine.position()).toBe(96);
  });

  it('never opens a master whose engine was closed while the server was asked', async () => {
    const { engine, journal } = await opened({ direct: false, startSec: 100 });
    read(journal);

    engine.destroy();
    await starts.answer('96');

    expect(read(journal)).toEqual([
      ...EVENTS.map((event) => `unlisten mpv://${event}`),
      'mpv_command ["set_property","speed",1]',
      'mpv_command ["set_property","volume",100]',
      'mpv_command ["stop"]',
    ]);
  });

  it('stops mpv first and then stops listening when closed before the shell answered', async () => {
    const journal: string[] = [];
    const { bridge } = fakeShell(journal);
    vi.stubGlobal('__TAURI__', bridge);
    const engine = new MpvEngine({
      client,
      item: movie('m1'),
      durationSec: 360,
      initialRendition: 0,
      startSec: 0,
      direct: true,
      listeners: listenersInto(journal),
    });
    engine.start();
    read(journal);

    engine.destroy();
    await settled();

    expect(read(journal)).toEqual([
      'mpv_command ["set_property","speed",1]',
      'mpv_command ["set_property","volume",100]',
      'mpv_command ["stop"]',
      ...EVENTS.map((event) => `unlisten mpv://${event}`),
      'mpv_status',
    ]);
  });
});

describe('MpvEngine commands while playing', () => {
  it('pauses mpv before it says so', async () => {
    const { engine, journal } = await playing({});

    engine.pause();

    expect(read(journal)).toEqual(['mpv_command ["set_property","pause",true]', 'onPause']);
  });

  it('seeks in the file with one command', async () => {
    const { engine, journal } = await playing({});

    engine.seekTo(200);

    expect(read(journal)).toEqual(['mpv_command ["seek",200,"absolute"]']);
  });

  it('seeks inside the running master on its own clock', async () => {
    const { engine, journal } = await playing({ direct: false });

    engine.seekTo(60);

    expect(read(journal)).toEqual(['mpv_command ["seek",60,"absolute"]']);
  });

  it('seeks an anchored master from its anchor', async () => {
    const { engine, journal } = await opened({ direct: false, startSec: 100 });
    await starts.answer('96');
    read(journal);

    engine.seekTo(120);

    expect(read(journal)).toEqual(['mpv_command ["seek",24,"absolute"]']);
    expect(engine.position()).toBe(120);
  });

  it('opens a master half a second into the film at once', async () => {
    const { journal } = await opened({ direct: false, startSec: 0.5 });

    expect(read(journal)).toContain('mpv_load ["master@0.5#1",0]');
  });

  it('keeps the length it has when mpv says none, and takes the shortest', async () => {
    const { journal, property } = await playing({});

    property('duration', 0);
    property('duration', 0.5);

    expect(read(journal)).toEqual(['onDuration 0.5']);
  });

  it('ignores the end of a file it cannot read', async () => {
    const { journal, emit } = await playing({});

    emit('end-file');
    emit('end-file', { reason: 7 });

    expect(read(journal)).toEqual([]);
  });

  it('opens a master further on, then plays by itself', async () => {
    const { engine, journal, emit } = await playing({ direct: false });

    engine.seekTo(300);
    expect(read(journal)).toEqual([]);
    await starts.answer('298');
    expect(read(journal)).toEqual(['mpv_load ["master@300#1",0]']);
    emit('file-loaded');
    expect(read(journal)).toEqual([
      'mpv_command ["set_property","af",""]',
      'onDuration 360',
      'onReady',
      'mpv_command ["set_property","pause",false]',
      'onPlay',
    ]);
  });

  it('opens the file again where it is told, and seeks there once it has loaded', async () => {
    const { engine, journal, emit } = await playing({});

    engine.restart(200);
    expect(read(journal)).toEqual(['mpv_load ["file",200]']);
    emit('file-loaded');

    expect(read(journal)).toEqual([
      'mpv_command ["seek",200,"absolute"]',
      'mpv_command ["set_property","aid",4]',
      'mpv_command ["set_property","af",""]',
      'onDuration 360',
      'onReady',
      'mpv_command ["set_property","pause",false]',
      'onPlay',
    ]);
  });

  it('switches the soundtrack of a file in place, and reopens a master for it', async () => {
    const file = await playing({});
    file.engine.setAudioRendition(0);
    expect(read(file.journal)).toEqual(['mpv_command ["set_property","aid",3]']);

    const master = await playing({ direct: false });
    master.engine.setAudioRendition(0);
    expect(read(master.journal)).toEqual(['mpv_load ["master@0#0",0]']);
  });

  it('reports each thing mpv says once, in the order it said it', async () => {
    const { journal, emit, property } = await playing({});

    property('duration', 400);
    property('time-pos', 12);
    property('demuxer-cache-time', 48);
    property('paused-for-cache', true);
    property('paused-for-cache', false);
    property('pause', true);
    property('pause', false);
    property('volume', 3);
    emit('end-file', { reason: 'eof' });

    expect(read(journal)).toEqual([
      'onDuration 400',
      'onTime 12',
      'onBuffered 48',
      'onWaiting',
      'onPlaying',
      'onPause',
      'onPlay',
      'onEnded',
    ]);
  });

  it('names its plane and how much film it holds for the debug panel', async () => {
    const { engine, property } = await playing({});

    property('demuxer-cache-time', 42.25);

    expect(engine.debugRows()).toEqual([
      { label: 'Plane', value: 'mpv' },
      { label: 'Demuxer cache', value: '42.3 s' },
    ]);
  });

  it('insets the picture with the four margins, left, top, right and bottom', async () => {
    const { engine, journal } = await playing({});

    engine.setRect({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 });

    expect(read(journal)).toEqual([
      'mpv_command ["set_property","video-margin-ratio-left",0.25]',
      'mpv_command ["set_property","video-margin-ratio-top",0.5]',
      'mpv_command ["set_property","video-margin-ratio-right",0.25]',
      'mpv_command ["set_property","video-margin-ratio-bottom",0.25]',
    ]);
  });
});

describe('MpvEngine commands after an error', () => {
  it('goes from the file to the master once, then says it failed', async () => {
    const { journal, emit, property } = await playing({});
    property('time-pos', 20);
    read(journal);

    emit('end-file', { reason: 'error' });
    expect(read(journal)).toEqual(['onWaiting']);
    await starts.answer('18');
    expect(read(journal)).toEqual(['mpv_load ["master@20#1",0]']);
    emit('end-file', { reason: 'error' });

    expect(read(journal)).toEqual(['onError']);
  });

  it('fails at once, without the master, when mpv itself is gone', async () => {
    const { journal, emit } = await playing({});

    emit('exited');
    emit('end-file', { reason: 'error' });

    expect(read(journal)).toEqual(['onError', 'onError']);
  });
});
