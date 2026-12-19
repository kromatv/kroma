import { NativeModules } from 'react-native';
import {
  CastContext,
  MediaHlsSegmentFormat,
  MediaHlsVideoSegmentFormat,
  type MediaInfo,
  MediaStreamType,
  RemoteMediaClient,
} from 'react-native-google-cast';
import type { CastLoadRequest, CastMediaInfo } from './load-request';

/** A turn the SDK reported in the life of the Cast session. */
export type CastSessionEvent = 'started' | 'startFailed' | 'suspended' | 'resumed' | 'ended';

/** A listener on the SDK, removed by calling `remove`. */
export interface CastSubscription {
  remove(): void;
}

/** The part of the phone's Cast SDK a bridge drives. What it reports is the
 *  native side's data, unparsed. */
export interface GoogleCastSdk {
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;
  devices(): Promise<unknown>;
  onDevices(listener: (devices: unknown) => void): CastSubscription;
  startSession(deviceId: string): Promise<boolean>;
  showChooser(): Promise<boolean>;
  endSession(): Promise<void>;
  sessionDevice(): Promise<unknown>;
  onSession(listener: (event: CastSessionEvent) => void): CastSubscription;
  mediaStatus(): Promise<unknown>;
  onMediaStatus(listener: (status: unknown) => void): CastSubscription;
  streamPosition(): Promise<unknown>;
  load(request: CastLoadRequest): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(positionSec: number): Promise<void>;
  setActiveTracks(ids: number[]): Promise<void>;
}

function mediaInfoFor({ hls, ...info }: CastMediaInfo): MediaInfo {
  const formats = hls
    ? {
        hlsSegmentFormat: MediaHlsSegmentFormat.FMP4,
        hlsVideoSegmentFormat: MediaHlsVideoSegmentFormat.FMP4,
      }
    : {};
  return { ...info, ...formats, streamType: MediaStreamType.BUFFERED };
}

function onSession(listener: (event: CastSessionEvent) => void): CastSubscription {
  const sessions = CastContext.getSessionManager();
  const subscriptions = [
    sessions.onSessionStarted(() => listener('started')),
    sessions.onSessionStartFailed(() => listener('startFailed')),
    sessions.onSessionSuspended(() => listener('suspended')),
    sessions.onSessionResumed(() => listener('resumed')),
    sessions.onSessionEnded(() => listener('ended')),
  ];
  return {
    remove: () => {
      for (const subscription of subscriptions) {
        subscription.remove();
      }
    },
  };
}

async function sessionDevice(): Promise<unknown> {
  const session = await CastContext.getSessionManager().getCurrentCastSession();
  return session ? session.getCastDevice() : null;
}

function reactNativeGoogleCast(): GoogleCastSdk {
  const discovery = CastContext.getDiscoveryManager();
  const sessions = CastContext.getSessionManager();
  const media = new RemoteMediaClient();
  return {
    startDiscovery: () => discovery.startDiscovery(),
    stopDiscovery: () => discovery.stopDiscovery(),
    devices: () => discovery.getDevices(),
    onDevices: (listener) => discovery.onDevicesUpdated(listener),
    startSession: (deviceId) => sessions.startSession(deviceId),
    showChooser: () => CastContext.showCastDialog(),
    endSession: () => sessions.endCurrentSession(true),
    sessionDevice,
    onSession,
    mediaStatus: () => media.getMediaStatus(),
    onMediaStatus: (listener) => media.onMediaStatusUpdated(listener),
    streamPosition: () => media.getStreamPosition(),
    load: (request) => media.loadMedia({ ...request, mediaInfo: mediaInfoFor(request.mediaInfo) }),
    play: () => media.play(),
    pause: () => media.pause(),
    seek: (positionSec) => media.seek({ position: positionSec }),
    setActiveTracks: (ids) => media.setActiveTrackIds(ids),
  };
}

/** The Cast SDK this build carries, or null where its native half is absent
 *  (Expo Go, a build from before it, a test). */
export function nativeGoogleCastSdk(): GoogleCastSdk | null {
  const native: unknown = NativeModules.RNGCCastContext;
  return native ? reactNativeGoogleCast() : null;
}
