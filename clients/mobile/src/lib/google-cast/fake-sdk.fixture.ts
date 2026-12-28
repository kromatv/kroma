import type { GoogleCastLoad, GoogleCastNote } from '@kromatv/core';
import type { CastLoadRequest } from './load-request';
import type { CastSessionEvent, CastSubscription, GoogleCastSdk } from './sdk';

interface Emitter<T> {
  on(listener: (value: T) => void): CastSubscription;
  emit(value: T): void;
  size(): number;
}

function emitter<T>(): Emitter<T> {
  const listeners = new Set<(value: T) => void>();
  return {
    on(listener) {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    emit(value) {
      for (const listener of listeners) {
        listener(value);
      }
    },
    size: () => listeners.size,
  };
}

export interface FakeReplies {
  devices: unknown;
  sessionDevice: unknown;
  mediaStatus: unknown;
  streamPosition: unknown;
  sessionAsked: boolean;
  chooserShown: boolean;
  loadFails: boolean;
}

export interface FakeSent {
  discovery: string[];
  sessions: string[];
  chooser: number;
  ended: number;
  loads: CastLoadRequest[];
  tracks: number[][];
  transport: string[];
}

/** A Cast SDK in memory: what it answers is `replies`, what it was asked is
 *  `sent`, and a report from the native side is an `emit`. */
export interface FakeCastSdk {
  sdk: GoogleCastSdk;
  replies: FakeReplies;
  sent: FakeSent;
  emitDevices(raw: unknown): void;
  emitSession(event: CastSessionEvent): void;
  emitMediaStatus(raw: unknown): void;
  listening(): number;
}

interface Emitters {
  devices: Emitter<unknown>;
  session: Emitter<CastSessionEvent>;
  media: Emitter<unknown>;
}

function noted<T>(note: () => unknown, answer: T): Promise<T> {
  note();
  return Promise.resolve(answer);
}

function sessionSide(replies: FakeReplies, sent: FakeSent, on: Emitters) {
  return {
    startDiscovery: () => noted(() => sent.discovery.push('start'), undefined),
    stopDiscovery: () => noted(() => sent.discovery.push('stop'), undefined),
    devices: () => Promise.resolve(replies.devices),
    onDevices: (listener: (devices: unknown) => void) => on.devices.on(listener),
    startSession: (deviceId: string) =>
      noted(() => sent.sessions.push(deviceId), replies.sessionAsked),
    showChooser: () => noted(() => (sent.chooser += 1), replies.chooserShown),
    endSession: () => noted(() => (sent.ended += 1), undefined),
    sessionDevice: () => Promise.resolve(replies.sessionDevice),
    onSession: (listener: (event: CastSessionEvent) => void) => on.session.on(listener),
  };
}

function mediaSide(replies: FakeReplies, sent: FakeSent, on: Emitters) {
  return {
    mediaStatus: () => Promise.resolve(replies.mediaStatus),
    onMediaStatus: (listener: (status: unknown) => void) => on.media.on(listener),
    streamPosition: () => Promise.resolve(replies.streamPosition),
    load: (request: CastLoadRequest) =>
      replies.loadFails
        ? Promise.reject(new Error('LOAD_FAILED'))
        : noted(() => sent.loads.push(request), undefined),
    play: () => noted(() => sent.transport.push('play'), undefined),
    pause: () => noted(() => sent.transport.push('pause'), undefined),
    setActiveTracks: (ids: number[]) => noted(() => sent.tracks.push(ids), undefined),
  };
}

function sdkOver(replies: FakeReplies, sent: FakeSent, on: Emitters): GoogleCastSdk {
  return { ...sessionSide(replies, sent, on), ...mediaSide(replies, sent, on) };
}

function freshReplies(): FakeReplies {
  return {
    devices: [],
    sessionDevice: null,
    mediaStatus: null,
    streamPosition: null,
    sessionAsked: true,
    chooserShown: true,
    loadFails: false,
  };
}

function freshSent(): FakeSent {
  return {
    discovery: [],
    sessions: [],
    chooser: 0,
    ended: 0,
    loads: [],
    tracks: [],
    transport: [],
  };
}

export function fakeCastSdk(): FakeCastSdk {
  const replies = freshReplies();
  const sent = freshSent();
  const on: Emitters = {
    devices: emitter<unknown>(),
    session: emitter<CastSessionEvent>(),
    media: emitter<unknown>(),
  };
  return {
    sdk: sdkOver(replies, sent, on),
    replies,
    sent,
    emitDevices: (raw) => on.devices.emit(raw),
    emitSession: (event) => on.session.emit(event),
    emitMediaStatus: (raw) => on.media.emit(raw),
    listening: () => on.devices.size() + on.session.size() + on.media.size(),
  };
}

/** A device as the SDK reports it, able to show video unless told otherwise. */
export function sdkDevice(
  deviceId: string,
  friendlyName: string,
  capabilities = ['VideoOut', 'AudioOut'],
) {
  return {
    deviceId,
    friendlyName,
    modelName: 'Chromecast',
    capabilities,
  };
}

/** A media status as the SDK reports it for a title KROMA loaded. */
export function sdkStatus(
  playerState: string,
  streamPosition: number,
  extra: Record<string, unknown> = {},
) {
  return {
    playerState,
    streamPosition,
    activeTrackIds: [],
    mediaInfo: {
      contentUrl: 'https://kroma.example/hls',
      streamDuration: 5400,
      customData: { itemId: 'item-1' },
    },
    ...extra,
  };
}

/** What a load of `castLoad` leaves on the TV. */
export const CAST_NOTE: GoogleCastNote = {
  itemId: 'item-1',
  originSec: 1197.5,
  audioIndex: 1,
  subtitleIndex: 2,
  rung: 0,
};

/** A title to cast: an anchored fMP4 stream with artwork and no subtitles. */
export function castLoad(over: Partial<GoogleCastLoad> = {}): GoogleCastLoad {
  return {
    itemId: 'item-1',
    note: CAST_NOTE,
    url: 'https://kroma.example/api/items/item-1/hls/master.m3u8?t=ticket',
    contentType: 'application/vnd.apple.mpegurl',
    startSec: 1200,
    durationSec: 5400,
    title: 'The Film',
    subtitle: '2024',
    image: 'https://kroma.example/poster.jpg',
    ...over,
  };
}
