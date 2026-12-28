import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castLoad } from './fake-sdk.fixture';
import { loadRequestFor } from './load-request';
import { type GoogleCastSdk, nativeGoogleCastSdk } from './sdk';

type Handler = (...args: unknown[]) => void;

interface NativeSide {
  present: boolean;
  handlers: Map<string, Handler>;
  removed: string[];
  calls: { method: string; args: unknown[] }[];
  session: { getCastDevice: () => Promise<unknown> } | null;
}

const native = vi.hoisted((): NativeSide => ({
  present: true,
  handlers: new Map(),
  removed: [],
  calls: [],
  session: null,
}));

function record(method: string) {
  return (...args: unknown[]) => {
    native.calls.push({ method, args });
    return Promise.resolve(`${method} answered`);
  };
}

function listen(event: string) {
  return (handler: Handler) => {
    native.handlers.set(event, handler);
    return { remove: () => native.removed.push(event) };
  };
}

vi.mock('react-native', () => ({
  NativeModules: {
    get RNGCCastContext() {
      return native.present ? {} : undefined;
    },
  },
}));

vi.mock('react-native-google-cast', () => ({
  CastContext: {
    getDiscoveryManager: () => ({
      startDiscovery: record('startDiscovery'),
      stopDiscovery: record('stopDiscovery'),
      getDevices: record('getDevices'),
      onDevicesUpdated: listen('devices'),
    }),
    getSessionManager: () => ({
      startSession: record('startSession'),
      endCurrentSession: record('endCurrentSession'),
      getCurrentCastSession: () => Promise.resolve(native.session),
      onSessionStarted: listen('started'),
      onSessionStartFailed: listen('startFailed'),
      onSessionSuspended: listen('suspended'),
      onSessionResumed: listen('resumed'),
      onSessionEnded: listen('ended'),
    }),
    showCastDialog: record('showCastDialog'),
  },
  RemoteMediaClient: class {
    loadMedia = record('loadMedia');
    getMediaStatus = record('getMediaStatus');
    getStreamPosition = record('getStreamPosition');
    onMediaStatusUpdated = listen('media');
    play = record('play');
    pause = record('pause');
    setActiveTrackIds = record('setActiveTrackIds');
  },
  MediaHlsSegmentFormat: { FMP4: 'FMP4' },
  MediaHlsVideoSegmentFormat: { FMP4: 'FMP4' },
  MediaStreamType: { BUFFERED: 'buffered' },
}));

function sdk() {
  const found = nativeGoogleCastSdk();
  if (!found) {
    throw new Error('no SDK');
  }
  return found;
}

function lastCall(method: string): unknown[] | undefined {
  return [...native.calls].reverse().find((call) => call.method === method)?.args;
}

beforeEach(() => {
  native.present = true;
  native.handlers.clear();
  native.removed = [];
  native.calls = [];
  native.session = null;
});

describe('nativeGoogleCastSdk', () => {
  it('is absent where the native half of the SDK is', () => {
    native.present = false;

    expect(nativeGoogleCastSdk()).toBeNull();
  });

  it.each<[string, (cast: GoogleCastSdk) => Promise<unknown>, unknown[]]>([
    ['startDiscovery', (cast) => cast.startDiscovery(), []],
    ['stopDiscovery', (cast) => cast.stopDiscovery(), []],
    ['getDevices', (cast) => cast.devices(), []],
    ['startSession', (cast) => cast.startSession('tv'), ['tv']],
    ['showCastDialog', (cast) => cast.showChooser(), []],
    ['getMediaStatus', (cast) => cast.mediaStatus(), []],
    ['getStreamPosition', (cast) => cast.streamPosition(), []],
    ['play', (cast) => cast.play(), []],
    ['pause', (cast) => cast.pause(), []],
    ['setActiveTrackIds', (cast) => cast.setActiveTracks([2, 4]), [[2, 4]]],
  ])('asks the native side for %s, and hands its answer back', async (method, ask, args) => {
    const answer = await ask(sdk());

    expect(native.calls).toEqual([{ method, args }]);
    expect(answer).toBe(`${method} answered`);
  });

  it.each<[string, GoogleCastSdk['onDevices']]>([
    ['devices', (listener) => sdk().onDevices(listener)],
    ['media', (listener) => sdk().onMediaStatus(listener)],
  ])('hands on what the native side reports of its %s until told to stop', (event, listenTo) => {
    const heard = vi.fn();
    const subscription = listenTo(heard);

    native.handlers.get(event)?.('as reported');
    subscription.remove();

    expect(heard).toHaveBeenCalledExactlyOnceWith('as reported');
    expect(native.removed).toEqual([event]);
  });

  it('tells the TV its stream is fMP4 in both its audio and video segments', async () => {
    await sdk().load(loadRequestFor(castLoad()));

    expect(lastCall('loadMedia')?.[0]).toMatchObject({
      mediaInfo: {
        hlsSegmentFormat: 'FMP4',
        hlsVideoSegmentFormat: 'FMP4',
        streamType: 'buffered',
      },
    });
  });

  it('reports every turn of the session to one listener and removes them together', () => {
    const events: string[] = [];
    const subscription = sdk().onSession((event) => events.push(event));

    for (const handler of native.handlers.values()) {
      handler({ id: 'session' });
    }
    subscription.remove();

    expect(events).toEqual(['started', 'startFailed', 'suspended', 'resumed', 'ended']);
    expect(native.removed).toHaveLength(5);
  });

  it('reads the device of the session in progress', async () => {
    native.session = { getCastDevice: () => Promise.resolve({ deviceId: 'tv' }) };

    expect(await sdk().sessionDevice()).toEqual({ deviceId: 'tv' });
  });

  it('reads no device without a session', async () => {
    expect(await sdk().sessionDevice()).toBeNull();
  });

  it('stops the receiver when it ends the session', async () => {
    await sdk().endSession();

    expect(lastCall('endCurrentSession')).toEqual([true]);
  });
});
