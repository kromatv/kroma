import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castLoad } from './fake-sdk.fixture';
import { loadRequestFor } from './load-request';
import { nativeGoogleCastSdk } from './sdk';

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
    return Promise.resolve(true);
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
    getDiscoveryManager: () => ({ startDiscovery: record('startDiscovery') }),
    getSessionManager: () => ({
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
    seek = record('seek');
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

  it('tells the TV an HLS load is fMP4 in both its audio and video segments', async () => {
    await sdk().load(loadRequestFor(castLoad()));

    expect(lastCall('loadMedia')?.[0]).toMatchObject({
      mediaInfo: {
        hlsSegmentFormat: 'FMP4',
        hlsVideoSegmentFormat: 'FMP4',
        streamType: 'buffered',
      },
    });
  });

  it('names no segment format for a direct file', async () => {
    await sdk().load(loadRequestFor(castLoad({ hls: false })));

    const request = lastCall('loadMedia')?.[0];
    expect(request).toMatchObject({ mediaInfo: { streamType: 'buffered' } });
    expect(request).not.toHaveProperty('mediaInfo.hlsSegmentFormat');
    expect(request).not.toHaveProperty('mediaInfo.hls');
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

  it('seeks to a position in seconds', async () => {
    await sdk().seek(42);

    expect(lastCall('seek')).toEqual([{ position: 42 }]);
  });
});
