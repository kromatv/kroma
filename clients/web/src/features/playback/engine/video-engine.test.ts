// @vitest-environment jsdom

import { decodableVideoCodecs, type EngineDecision } from '@kromatv/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeVideo } from '@kromatv/core/test';
import type { MovieView } from '#web/shared/lib/connection/api';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';
import {
  type AttachSourceOptions,
  attachMediaSource as attachOwnedMediaSource,
} from './video-engine';

const H = vi.hoisted(() => {
  const hlsMasterUrl = vi.fn(
    (id: string, aac: boolean, startSec: number, audio: number) =>
      `hls:${id}:${aac}:${startSec}:${audio}`,
  );
  const instances: Array<{
    loadSource: ReturnType<typeof vi.fn>;
    attachMedia: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }> = [];
  class FakeHls {
    static supported = true;
    static Events = { ERROR: 'hlsError' };
    static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' };
    static isSupported() {
      return FakeHls.supported;
    }
    on = vi.fn();
    startLoad = vi.fn();
    recoverMediaError = vi.fn();
    loadSource = vi.fn();
    attachMedia = vi.fn();
    destroy = vi.fn();
    constructor(_cfg: unknown) {
      instances.push(this);
    }
  }
  const shakaInstances: Array<{
    attach: ReturnType<typeof vi.fn>;
    load: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    configure: ReturnType<typeof vi.fn>;
    fail: (detail: unknown) => void;
    asked: string[];
  }> = [];
  class FakeShakaPlayer {
    static supported = true;
    static loadFails = false;
    static isBrowserSupported() {
      return FakeShakaPlayer.supported;
    }
    attach = vi.fn(() => Promise.resolve());
    asked: string[] = [];
    load = vi.fn((url: string) => {
      const request = { uris: [url] };
      this.requestFilters.forEach((filter) => filter(0, request));
      this.asked = request.uris;
      return FakeShakaPlayer.loadFails
        ? Promise.reject(new Error('manifest 404'))
        : Promise.resolve();
    });
    destroy = vi.fn(() => Promise.resolve());
    configure = vi.fn(() => true);
    requestFilters: Array<(type: number, request: { uris: string[] }) => void> = [];
    getNetworkingEngine = () => ({
      registerRequestFilter: (filter: (typeof this.requestFilters)[number]) => {
        this.requestFilters.push(filter);
      },
      registerResponseFilter: vi.fn(),
    });
    retryStreaming = vi.fn(() => true);
    isBuffering = () => true;
    errorListeners: Array<(event: { detail: unknown }) => void> = [];
    addEventListener = vi.fn((_type: string, listener: (event: { detail: unknown }) => void) => {
      this.errorListeners.push(listener);
    });
    fail = (detail: unknown) => {
      for (const listener of this.errorListeners) {
        listener({ detail });
      }
    };
    constructor() {
      shakaInstances.push(this);
    }
  }
  const installAll = vi.fn();
  const FakeShaka = {
    Player: FakeShakaPlayer,
    polyfill: { installAll },
    net: {
      HttpFetchPlugin: { parse: vi.fn() },
      NetworkingEngine: { PluginPriority: { APPLICATION: 3 }, registerScheme: vi.fn() },
    },
  };
  return { hlsMasterUrl, instances, FakeHls, shakaInstances, FakeShaka, installAll };
});

vi.mock('#web/shared/lib/connection/api', () => ({
  kromaClient: () => ({
    media: { hlsMasterUrl: H.hlsMasterUrl, streamUrl: (id: string) => `stream://${id}` },
  }),
}));
vi.mock('hls.js', () => ({ default: H.FakeHls }));
vi.mock('shaka-player/dist/shaka-player.hls-es2021.js', () => ({ default: H.FakeShaka }));

const item = { id: 'w1', stream: 'stream://w1', durationMs: 7_200_000 } as unknown as MovieView;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

afterEach(() => {
  H.hlsMasterUrl.mockClear();
  H.instances.length = 0;
  H.FakeHls.supported = true;
  H.shakaInstances.length = 0;
  H.FakeShaka.Player.supported = true;
  H.FakeShaka.Player.loadFails = false;
  H.installAll.mockClear();
});

function base(over: Partial<AttachSourceOptions> = {}): AttachSourceOptions {
  return {
    v: fakeVideo().el,
    item,
    decision: { kind: 'direct', aacMaster: false } as EngineDecision,
    useNativeHls: false,
    useShaka: false,
    startSec: 0,
    audioRel: 0,
    hlsRef: { current: null },
    shakaRef: { current: null },
    setUseHls: vi.fn(),
    setReady: vi.fn(),
    onGiveUp: vi.fn(),
    onRefused: vi.fn(),
    ...over,
  };
}

describe('attachMediaSource direct-play', () => {
  it('points a bare <video> at the original stream and marks direct', () => {
    const fv = fakeVideo();
    const opts = base({ v: fv.el });
    const cleanup = attachMediaSource(opts);
    expect(opts.setUseHls).toHaveBeenCalledWith(false);
    expect(fv.get('src')).toBe('stream://w1');
    expect(fv.get('preload')).toBe('auto');
    cleanup();
    expect(fv.get('src')).toBe('');
  });

  it('resume-seeks to the absolute start once metadata is available', () => {
    const fv = fakeVideo({ readyState: 0 });
    attachMediaSource(base({ v: fv.el, startSec: 300 }));
    expect(fv.get('currentTime')).toBe(0);
    fv.fire('loadedmetadata');
    expect(fv.get('currentTime')).toBe(300);
  });

  it('seeks immediately when the element already has metadata', () => {
    const fv = fakeVideo({ readyState: 1, currentTime: 0 });
    attachMediaSource(base({ v: fv.el, startSec: 300 }));
    expect(fv.get('currentTime')).toBe(300);
  });

  it('leaves a clock already within a second of the anchor alone', () => {
    const fv = fakeVideo({ readyState: 1, currentTime: 300 });
    attachMediaSource(base({ v: fv.el, startSec: 300.5 }));
    expect(fv.get('currentTime')).toBe(300);
  });
});

const hlsOpts = (over: Partial<AttachSourceOptions> = {}) =>
  base({
    decision: { kind: 'web-mse', aacMaster: true } as EngineDecision,
    startSec: 600,
    audioRel: 2,
    ...over,
  });

describe('attachMediaSource HLS master', () => {
  it('native HLS points the element at the muxed master URL', () => {
    const fv = fakeVideo();
    const opts = hlsOpts({ v: fv.el, useNativeHls: true });
    attachMediaSource(opts);
    expect(opts.setUseHls).toHaveBeenCalledWith(true);
    expect(H.hlsMasterUrl).toHaveBeenCalledWith('w1', true, 600, 2, {
      videoCodecs: decodableVideoCodecs(),
      sixSpeakers: false,
    });
    expect(fv.get('src')).toBe('hls:w1:true:600:2');
  });

  it('hls.js attaches the master and stores the instance, then destroys on cleanup', async () => {
    const fv = fakeVideo();
    const opts = hlsOpts({ v: fv.el });
    const cleanup = attachMediaSource(opts);
    await tick();
    expect(H.instances).toHaveLength(1);
    const inst = H.instances[0];
    expect(inst?.loadSource).toHaveBeenCalledWith('hls:w1:true:600:2');
    expect(inst?.attachMedia).toHaveBeenCalledWith(fv.el);
    expect(opts.hlsRef.current).toBe(inst);
    cleanup();
    expect(inst?.destroy).toHaveBeenCalled();
    expect(opts.hlsRef.current).toBeNull();
  });

  it('falls back to a native src when hls.js is unsupported', async () => {
    H.FakeHls.supported = false;
    const fv = fakeVideo();
    attachMediaSource(hlsOpts({ v: fv.el }));
    await tick();
    expect(H.instances).toHaveLength(0);
    expect(fv.get('src')).toBe('hls:w1:true:600:2');
  });

  it('never builds an engine for an element already detached', async () => {
    const fv = fakeVideo();
    const cleanup = attachMediaSource(hlsOpts({ v: fv.el }));
    cleanup();
    await tick();
    expect(H.instances).toHaveLength(0);
    expect(fv.get('src')).toBe('');
  });

  it('native HLS releases the element on cleanup', () => {
    const fv = fakeVideo();
    const cleanup = attachMediaSource(hlsOpts({ v: fv.el, useNativeHls: true }));
    expect(fv.get('src')).toBe('hls:w1:true:600:2');
    cleanup();
    expect(fv.get('src')).toBe('');
  });
});

const shakaOpts = (over: Partial<AttachSourceOptions> = {}) => hlsOpts({ useShaka: true, ...over });

describe('attachMediaSource HLS master via Shaka', () => {
  it('installs polyfills, attaches and loads the muxed master, then destroys on cleanup', async () => {
    const fv = fakeVideo();
    const opts = shakaOpts({ v: fv.el });
    const cleanup = attachMediaSource(opts);
    expect(opts.setUseHls).toHaveBeenCalledWith(true);
    await tick();
    expect(H.installAll).toHaveBeenCalled();
    expect(H.shakaInstances).toHaveLength(1);
    const inst = H.shakaInstances[0];
    expect(inst?.attach).toHaveBeenCalledWith(fv.el);
    expect(inst?.load).toHaveBeenCalledWith('hls:w1:true:600:2', 0);
    // Shaka's own default bufferingGoal is 10 s.
    const cfg = inst?.configure.mock.calls[0]?.[0] as {
      streaming?: { bufferingGoal?: number };
    };
    expect(cfg?.streaming?.bufferingGoal).toBeGreaterThanOrEqual(60);
    cleanup();
    expect(inst?.destroy).toHaveBeenCalled();
  });

  it('answers Shaka with the master already read', async () => {
    const from = 'https://home.test/parts.m3u8';
    attachMediaSource(shakaOpts({ master: { from, text: '#EXTM3U' } }));

    await tick();

    const [player] = H.shakaInstances;
    expect(player?.load).toHaveBeenCalledWith(from, 0);
    expect(player?.asked).toEqual([expect.stringMatching(/^blob:/)]);
  });

  it('lets a film start before its cushion is in where its beginning came along', async () => {
    const master = {
      from: 'https://home.test/parts.m3u8',
      text: '#EXTM3U',
      take: async () => null,
      startable: Promise.resolve(),
    };
    attachMediaSource(shakaOpts({ master }));

    await tick();

    expect(H.shakaInstances[0]?.configure).toHaveBeenLastCalledWith({
      streaming: { rebufferingGoal: 0.75 },
    });
  });

  it('asks for the piece after the beginning that came along', async () => {
    const fetched = vi.fn(async (_url: string) => new Response('film'));
    vi.stubGlobal('fetch', fetched);
    const { HttpFetchPlugin, NetworkingEngine } = H.FakeShaka.net;
    const data = new TextEncoder().encode('#EXTM3U\nseg_0.m4s\nseg_1.m4s\n');
    HttpFetchPlugin.parse.mockReturnValueOnce({ promise: Promise.resolve({ data }) });
    const from = 'https://home.test/parts.m3u8';
    const last = { uri: 'https://home.test/seg_0.m4s', nearlyIn: Promise.resolve() };
    attachMediaSource(shakaOpts({ master: { from, text: '#EXTM3U', last } }));
    await tick();

    const [, askShaka] = NetworkingEngine.registerScheme.mock.lastCall ?? [];
    askShaka(from, {}, 0);
    await tick();

    expect(fetched.mock.calls.map(([url]) => url)).toEqual(['https://home.test/seg_1.m4s']);
  });

  it('leaves Shaka to ask for a master nobody read', async () => {
    attachMediaSource(shakaOpts());

    await tick();

    expect(H.shakaInstances[0]?.asked).toEqual(['hls:w1:true:600:2']);
  });

  it('uses Shaka even when useNativeHls is set', async () => {
    const fv = fakeVideo();
    attachMediaSource(shakaOpts({ v: fv.el, useNativeHls: true }));
    await tick();
    expect(H.shakaInstances).toHaveLength(1);
    expect(fv.get('src')).toBe('');
  });

  it('falls back to a native src when Shaka is unsupported', async () => {
    H.FakeShaka.Player.supported = false;
    const fv = fakeVideo();
    attachMediaSource(shakaOpts({ v: fv.el }));
    await tick();
    expect(H.shakaInstances).toHaveLength(0);
    expect(fv.get('src')).toBe('hls:w1:true:600:2');
  });

  it('never builds a player for an element already detached', async () => {
    const fv = fakeVideo();
    const cleanup = attachMediaSource(shakaOpts({ v: fv.el }));
    cleanup();
    await tick();
    expect(H.shakaInstances).toHaveLength(0);
    expect(H.installAll).not.toHaveBeenCalled();
  });

  it('survives a manifest Shaka cannot load', async () => {
    H.FakeShaka.Player.loadFails = true;
    const fv = fakeVideo();
    attachMediaSource(shakaOpts({ v: fv.el }));
    await tick();
    await tick();
    expect(H.shakaInstances[0]?.load).toHaveBeenCalled();
  });

  it('gives up on a picture the decoder refused, which Shaka recovers silently into nothing', async () => {
    const fv = fakeVideo();
    const opts = shakaOpts({ v: fv.el });
    attachMediaSource(opts);
    await tick();

    fv.set('error', { code: 3 });
    fv.fire('error');

    expect(opts.onGiveUp).toHaveBeenCalledTimes(1);
  });

  it('takes an aborted fetch for what it is, not a failure', async () => {
    const fv = fakeVideo();
    const opts = shakaOpts({ v: fv.el });
    attachMediaSource(opts);
    await tick();

    fv.set('error', { code: 1 });
    fv.fire('error');

    expect(opts.onGiveUp).not.toHaveBeenCalled();
  });

  it('reports a segment the server no longer holds as refused', async () => {
    const opts = shakaOpts();
    attachMediaSource(opts);
    await tick();

    H.shakaInstances[0]?.fail({ code: 1001, severity: 2, data: ['seg_00023.m4s', 404] });

    expect(opts.onRefused).toHaveBeenCalledWith(404);
    expect(opts.onGiveUp).not.toHaveBeenCalled();
  });

  it('ignores what Shaka reports once the source is detached', async () => {
    const opts = shakaOpts();
    const cleanup = attachMediaSource(opts);
    await tick();

    cleanup();
    H.shakaInstances[0]?.fail({ code: 1001, severity: 2, data: ['seg_00023.m4s', 404] });

    expect(opts.onGiveUp).not.toHaveBeenCalled();
  });

  it('stops listening for errors once the source is detached', async () => {
    const fv = fakeVideo();
    const opts = shakaOpts({ v: fv.el });
    const cleanup = attachMediaSource(opts);
    await tick();

    cleanup();
    fv.set('error', { code: 3 });
    fv.fire('error');

    expect(opts.onGiveUp).not.toHaveBeenCalled();
  });
});

const attachMediaSource = (opts: AttachSourceOptions) =>
  attachOwnedMediaSource(opts, { client: testClient });
const testClient = createWebTestClient({
  media: { hlsMasterUrl: H.hlsMasterUrl, streamUrl: (id: string) => `stream://${id}` },
});
