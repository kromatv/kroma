import { z } from 'zod';

type Ctor<A extends unknown[], T> = new (...args: A) => T;
type Done = () => void;
type Failed = (error: unknown) => void;

/** An image a TV draws beside the title. */
export interface SdkImage {
  url: string;
}

/** What a TV shows about the title it plays. */
export interface SdkMetadata {
  title?: string;
  subtitle?: string;
  images?: SdkImage[];
}

/** A side-loaded text track, as `chrome.cast.media.Track` takes it. */
export interface SdkTrack {
  trackContentId?: string;
  trackContentType?: string;
  subtype?: string;
  name?: string;
  language?: string;
}

/** The media a LOAD names, as `chrome.cast.media.MediaInfo` takes it. */
export interface SdkMediaInfo {
  streamType?: string;
  duration?: number;
  metadata?: SdkMetadata;
  tracks?: SdkTrack[];
  customData?: Record<string, string>;
  hlsSegmentFormat?: string;
  hlsVideoSegmentFormat?: string;
}

/** A LOAD, as `chrome.cast.media.LoadRequest` takes it. */
export interface SdkLoadRequest {
  autoplay?: boolean;
  currentTime?: number;
  activeTrackIds?: number[];
}

/** A seek, as `chrome.cast.media.SeekRequest` takes it. */
export interface SdkSeekRequest {
  currentTime?: number;
}

/** The media a TV holds, `chrome.cast.media.Media`, by the calls made on it. */
export interface SdkMedia {
  play(request: object, done: Done, failed: Failed): void;
  pause(request: object, done: Done, failed: Failed): void;
  seek(request: SdkSeekRequest, done: Done, failed: Failed): void;
  editTracksInfo(request: object, done: Done, failed: Failed): void;
  addUpdateListener(listener: (alive: unknown) => void): void;
  removeUpdateListener(listener: (alive: unknown) => void): void;
  getEstimatedTime(): unknown;
}

/** An open session, `cast.framework.CastSession`, by the calls made on it. */
export interface SdkSession {
  getCastDevice(): unknown;
  getMediaSession(): unknown;
  loadMedia(request: SdkLoadRequest): Promise<unknown>;
  addEventListener(type: string, handler: (event: unknown) => void): void;
  removeEventListener(type: string, handler: (event: unknown) => void): void;
}

/** `cast.framework.CastContext.getInstance()`, by the calls made on it. */
export interface SdkContext {
  setOptions(options: { receiverApplicationId: string; autoJoinPolicy: string }): void;
  addEventListener(type: string, handler: () => void): void;
  getCastState(): unknown;
  getCurrentSession(): unknown;
  requestSession(): Promise<unknown>;
  endCurrentSession(stopCasting: unknown): void;
}

function isFunction(value: unknown): boolean {
  return typeof value === 'function';
}

function withMethods(names: readonly string[]) {
  return (value: unknown): boolean =>
    typeof value === 'object' &&
    value !== null &&
    names.every((name) => isFunction(Reflect.get(value, name)));
}

function ctor<A extends unknown[], T>() {
  return z.custom<Ctor<A, T>>(isFunction);
}

/** The SDK's context, checked for the calls made on it. */
export const SdkContext = z.custom<SdkContext>(
  withMethods([
    'setOptions',
    'addEventListener',
    'getCastState',
    'getCurrentSession',
    'requestSession',
    'endCurrentSession',
  ]),
);

/** A session, checked for the calls made on it. */
export const SdkSession = z.custom<SdkSession>(
  withMethods([
    'getCastDevice',
    'getMediaSession',
    'loadMedia',
    'addEventListener',
    'removeEventListener',
  ]),
);

/** A media session, checked for the calls made on it. */
export const SdkMedia = z.custom<SdkMedia>(
  withMethods([
    'play',
    'pause',
    'seek',
    'editTracksInfo',
    'addUpdateListener',
    'removeUpdateListener',
    'getEstimatedTime',
  ]),
);

/** `cast.framework.MediaSessionEventData`. */
export const MediaSessionEvent = z.object({ mediaSession: SdkMedia });

/** `chrome.cast.Receiver`, by the fields read from it. */
export const ReceiverData = z.object({ friendlyName: z.string(), label: z.string() });

const TrackData = z.object({
  trackId: z.number(),
  type: z.string(),
  name: z.string().nullish(),
  language: z.string().nullish(),
});

/** `chrome.cast.media.Media`, by the fields read from it. */
export const MediaData = z.object({
  playerState: z.string(),
  idleReason: z.string().nullish(),
  currentTime: z.number().catch(0),
  activeTrackIds: z.array(z.number()).nullish().catch(null),
  media: z
    .object({
      contentId: z.string().catch(''),
      duration: z.number().nullish().catch(null),
      customData: z.object({ itemId: z.string() }).nullish().catch(null),
      tracks: z.array(TrackData).nullish().catch(null),
    })
    .nullish()
    .catch(null),
});

const Media = z.object({
  DEFAULT_MEDIA_RECEIVER_APP_ID: z.string(),
  MediaInfo: ctor<[contentId: string, contentType: string], SdkMediaInfo>(),
  LoadRequest: ctor<[media: SdkMediaInfo], SdkLoadRequest>(),
  GenericMediaMetadata: ctor<[], SdkMetadata>(),
  Track: ctor<[trackId: number, type: string], SdkTrack>(),
  EditTracksInfoRequest: ctor<[activeTrackIds: number[]], object>(),
  PlayRequest: ctor<[], object>(),
  PauseRequest: ctor<[], object>(),
  SeekRequest: ctor<[], SdkSeekRequest>(),
  TrackType: z.object({ TEXT: z.string(), AUDIO: z.string(), VIDEO: z.string() }),
  TextTrackType: z.object({ SUBTITLES: z.string() }),
  StreamType: z.object({ BUFFERED: z.string() }),
  HlsSegmentFormat: z.object({ FMP4: z.string() }),
  HlsVideoSegmentFormat: z.object({ FMP4: z.string() }),
  PlayerState: z.object({
    IDLE: z.string(),
    PLAYING: z.string(),
    PAUSED: z.string(),
    BUFFERING: z.string(),
  }),
  IdleReason: z.object({
    FINISHED: z.string(),
    ERROR: z.string(),
    CANCELLED: z.string(),
    INTERRUPTED: z.string(),
  }),
});

const Framework = z.object({
  CastContext: z.custom<{ getInstance(): unknown }>(withMethods(['getInstance'])),
  CastContextEventType: z.object({
    CAST_STATE_CHANGED: z.string(),
    SESSION_STATE_CHANGED: z.string(),
  }),
  SessionEventType: z.object({ MEDIA_SESSION: z.string() }),
  CastState: z.object({ NO_DEVICES_AVAILABLE: z.string() }),
});

const Globals = z.object({
  framework: Framework,
  chrome: z.object({
    AutoJoinPolicy: z.object({ ORIGIN_SCOPED: z.string() }),
    Image: ctor<[url: string], SdkImage>(),
    media: Media,
  }),
});

/** The parts of Google's Web Sender SDK this sender uses: `cast.framework` and
 *  `chrome.cast`, each checked before it is called. */
export type CastSdk = z.infer<typeof Globals>;

/** The SDK the page's `cast_sender.js` defined, or null when its globals are
 *  missing or not shaped as documented. */
export function readCastSdk(win: object): CastSdk | null {
  const framework: unknown = Reflect.get(Object(Reflect.get(win, 'cast')), 'framework');
  const chrome: unknown = Reflect.get(Object(Reflect.get(win, 'chrome')), 'cast');
  const parsed = Globals.safeParse({ framework, chrome });
  return parsed.success ? parsed.data : null;
}
