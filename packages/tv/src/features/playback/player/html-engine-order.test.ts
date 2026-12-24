// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { fakeVideo } from '@kromatv/core/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { heldMasterStarts, listenersInto, read, recordedInto } from './engine-journal.fixture';
import { HtmlEngine, type HtmlOptions } from './html-engine';

const H = vi.hoisted(() => ({ note: (_line: string): void => undefined }));

vi.mock('hls.js', () => ({
  default: class {
    static Events = { ERROR: 'hlsError' };
    static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' };
    static isSupported = () => true;
    constructor(config: { startPosition: number }) {
      H.note(`new Hls from ${config.startPosition}`);
    }
    on = (event: string) => H.note(`hls.on ${event}`);
    loadSource = (url: string) => H.note(`hls.loadSource ${url}`);
    attachMedia = () => H.note('hls.attachMedia');
    destroy = () => H.note('hls.destroy');
  },
}));

vi.mock('shaka-player/dist/shaka-player.compiled.js', () => ({
  default: {
    polyfill: { installAll: () => H.note('shaka.installAll') },
    Player: class {
      static isBrowserSupported = () => true;
      constructor() {
        H.note('new Shaka');
      }
      configure = () => H.note('shaka.configure');
      getNetworkingEngine = () => null;
      addEventListener = (event: string) => H.note(`shaka.on ${event}`);
      attach = () => Promise.resolve(H.note('shaka.attach'));
      load = (url: string, at: number) => Promise.resolve(H.note(`shaka.load ${url} ${at}`));
      destroy = () => Promise.resolve(H.note('shaka.destroy'));
    },
  },
}));

const client = fakeClient({
  media: {
    streamUrl: () => 'file',
    hlsMasterUrl: (...[, aac, startSec, audio]) => `master@${startSec}#${audio}${aac ? 'aac' : ''}`,
  },
});

const LANDING = ['loadedmetadata', 'canplay', 'seeked', 'timeupdate'];
const LANDS = LANDING.map((type) => `addEventListener("${type}")`);
const STOPS_LANDING = LANDING.map((type) => `removeEventListener("${type}")`);

let starts = heldMasterStarts();

function opened(over: Partial<HtmlOptions>) {
  const journal: string[] = [];
  H.note = (line) => {
    journal.push(line);
  };
  const video = fakeVideo();
  const engine = new HtmlEngine({
    video: recordedInto(journal, video.el),
    client,
    item: movie('m1'),
    direct: false,
    masterAac: true,
    masterShaka: false,
    forceNativeHls: true,
    initialRendition: 1,
    durationSec: 360,
    startSec: 0,
    listeners: listenersInto(journal),
    ...over,
  });
  const lines = () => read(journal).filter((line) => !line.startsWith('canPlayType'));
  return { engine, journal, video, lines };
}

async function playing(over: Partial<HtmlOptions>) {
  const player = opened(over);
  await starts.answer('0');
  player.engine.play();
  player.lines();
  return player;
}

beforeEach(() => {
  starts = heldMasterStarts();
  vi.stubGlobal('fetch', starts.fetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HtmlEngine calls while opening', () => {
  it('gives the element a file, and seeks to the resume point once it knows its length', () => {
    const { lines, video } = opened({ direct: true, startSec: 30 });

    expect(lines().slice(-3)).toEqual([
      'src = "file"',
      'preload = "auto"',
      'addEventListener("loadedmetadata")',
    ]);
    video.fire('loadedmetadata');
    expect(lines()).toEqual([
      'onReady',
      'currentTime = 30',
      'removeEventListener("loadedmetadata")',
    ]);
  });

  it('gives the element an anchored master once the server has named its start', async () => {
    const { engine, lines } = opened({ startSec: 100 });
    lines();

    await starts.answer('96');

    expect(lines()).toEqual(['src = "master@100#1aac"', 'preload = "auto"', ...LANDS]);
    expect(engine.position()).toBe(96);
  });

  it('opens hls.js on the master, then hands it the element', async () => {
    const { lines } = opened({ startSec: 100, forceNativeHls: false });
    lines();

    await starts.answer('96');
    await vi.dynamicImportSettled();

    expect(lines()).toEqual([
      'new Hls from 0',
      'hls.on hlsError',
      'hls.loadSource master@100#1aac',
      'hls.attachMedia',
    ]);
  });

  it('hands Shaka the element before the master', async () => {
    const { lines } = opened({ startSec: 100, forceNativeHls: false, masterShaka: true });
    lines();

    await starts.answer('96');
    await vi.dynamicImportSettled();

    expect(lines()).toEqual([
      'shaka.installAll',
      'new Shaka',
      'shaka.configure',
      'shaka.on error',
      'shaka.attach',
      'shaka.load master@100#1aac 0',
    ]);
  });

  it('never gives a master to the element of an engine closed while the server was asked', async () => {
    const { engine, lines } = opened({ startSec: 100 });
    lines();

    engine.destroy();
    await starts.answer('96');

    expect(lines().slice(-4)).toEqual([
      'removeAttribute("src")',
      'defaultPlaybackRate = 1',
      'volume = 1',
      'load()',
    ]);
  });
});

describe('HtmlEngine calls while playing', () => {
  it('lets go of the source before it asks for a master further on, then plays by itself', async () => {
    const { engine, lines, video } = await playing({});

    engine.seekTo(300);
    expect(lines()).toEqual([
      ...STOPS_LANDING,
      'removeAttribute("src")',
      'addEventListener("canplay", {"once":true})',
    ]);
    await starts.answer('298');
    expect(lines()).toEqual(['src = "master@300#1aac"', 'preload = "auto"', ...LANDS]);
    video.fire('canplay');

    expect(lines()).toEqual(['onReady', 'play()', ...STOPS_LANDING]);
  });

  it('closes hls.js before it lets go of the source', async () => {
    const { engine, lines } = await playing({ forceNativeHls: false });
    await vi.dynamicImportSettled();
    lines();

    engine.seekTo(300);

    expect(lines()).toEqual([
      'hls.destroy',
      'removeAttribute("src")',
      'addEventListener("canplay", {"once":true})',
    ]);
  });

  it('closes Shaka before it lets go of the source', async () => {
    const { engine, lines } = await playing({ forceNativeHls: false, masterShaka: true });
    await vi.dynamicImportSettled();
    lines();

    engine.pause();
    engine.seekTo(300);

    expect(lines()).toEqual(['pause()', 'shaka.destroy', 'removeAttribute("src")']);
  });

  it('moves the element inside what it holds without a new source', async () => {
    const { engine, lines, video } = await playing({});
    video.setBuffered([[0, 90]]);

    engine.seekTo(60);

    expect(lines()).toEqual([...STOPS_LANDING, 'currentTime = 60']);
  });

  it('asks for another master for another soundtrack', async () => {
    const { engine, lines } = await playing({});

    engine.setAudioRendition(0);
    await starts.answer('0');

    expect(lines()).toEqual([
      'removeAttribute("src")',
      ...STOPS_LANDING,
      'addEventListener("canplay", {"once":true})',
      'src = "master@0#0aac"',
      'preload = "auto"',
      ...LANDS,
    ]);
  });

  it('calls off the play it was waiting for when it is closed, and empties the element last', async () => {
    const { engine, lines } = await playing({});
    engine.seekTo(300);
    await starts.answer('298');
    lines();

    engine.destroy();

    expect(lines().slice(-9)).toEqual([
      'removeAttribute("src")',
      ...STOPS_LANDING,
      'removeEventListener("canplay")',
      'defaultPlaybackRate = 1',
      'volume = 1',
      'load()',
    ]);
  });
});
