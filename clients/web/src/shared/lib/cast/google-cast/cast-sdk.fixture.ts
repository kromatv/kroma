import { vi } from 'vitest';

type Done = () => void;
type Failed = (error: unknown) => void;

const CONTEXT_EVENTS = {
  CAST_STATE_CHANGED: 'caststatechanged',
  SESSION_STATE_CHANGED: 'sessionstatechanged',
};
const MEDIA_SESSION = 'mediasession';

class Named {
  readonly args: unknown[];
  [field: string]: unknown;

  constructor(...args: unknown[]) {
    this.args = args;
  }
}

class FakeMediaInfo extends Named {
  readonly contentId: unknown;
  readonly contentType: unknown;

  constructor(...args: unknown[]) {
    super(...args);
    this.contentId = args[0];
    this.contentType = args[1];
  }
}

class FakeMedia {
  playerState = 'BUFFERING';
  idleReason: string | null = null;
  currentTime = 0;
  activeTrackIds: number[] | null = null;
  estimated: unknown = undefined;
  readonly media: Named;
  readonly listeners = new Set<(alive: unknown) => void>();
  readonly refuse = { orders: false };
  readonly play = vi.fn((_request: object, done: Done, failed: Failed) =>
    this.answer(done, failed),
  );
  readonly pause = vi.fn((_request: object, done: Done, failed: Failed) =>
    this.answer(done, failed),
  );
  readonly seek = vi.fn((_request: object, done: Done, failed: Failed) =>
    this.answer(done, failed),
  );
  readonly editTracksInfo = vi.fn((_request: object, done: Done, failed: Failed) =>
    this.answer(done, failed),
  );

  constructor(media: Named = new FakeMediaInfo()) {
    this.media = media;
  }

  addUpdateListener(listener: (alive: unknown) => void): void {
    this.listeners.add(listener);
  }

  removeUpdateListener(listener: (alive: unknown) => void): void {
    this.listeners.delete(listener);
  }

  getEstimatedTime(): unknown {
    return this.estimated ?? this.currentTime;
  }

  report(change: Partial<Pick<FakeMedia, 'playerState' | 'idleReason' | 'currentTime'>>): void {
    Object.assign(this, change);
    for (const listener of this.listeners) {
      listener(true);
    }
  }

  close(): void {
    for (const listener of this.listeners) {
      listener(false);
    }
  }

  private answer(done: Done, failed: Failed): void {
    if (this.refuse.orders) {
      failed({ code: 'session_error' });
      return;
    }
    done();
  }
}

class FakeSession {
  readonly device: unknown;
  media: FakeMedia | null = null;
  readonly handlers = new Set<(event: unknown) => void>();
  readonly loadMedia = vi.fn((request: Named): Promise<unknown> => {
    const info = request.args[0];
    this.start(new FakeMedia(info instanceof Named ? info : undefined));
    return Promise.resolve(undefined);
  });

  constructor(device: unknown) {
    this.device = device;
  }

  getCastDevice(): unknown {
    return this.device;
  }

  getMediaSession(): FakeMedia | null {
    return this.media;
  }

  addEventListener(type: string, handler: (event: unknown) => void): void {
    if (type === MEDIA_SESSION) {
      this.handlers.add(handler);
    }
  }

  removeEventListener(_type: string, handler: (event: unknown) => void): void {
    this.handlers.delete(handler);
  }

  start(media: FakeMedia): void {
    this.media = media;
    for (const handler of this.handlers) {
      handler({ mediaSession: media });
    }
  }
}

class FakeContext {
  castState = 'NO_DEVICES_AVAILABLE';
  session: FakeSession | null = null;
  readonly handlers = new Map<string, Set<() => void>>();
  readonly setOptions = vi.fn();
  readonly endCurrentSession = vi.fn((_stopCasting: unknown) => {
    this.session = null;
    this.emit(CONTEXT_EVENTS.SESSION_STATE_CHANGED);
  });
  readonly requestSession = vi.fn((): Promise<unknown> => {
    this.open({ friendlyName: 'Salon%20TV', label: 'abc123' });
    return Promise.resolve(null);
  });

  addEventListener(type: string, handler: () => void): void {
    const known = this.handlers.get(type) ?? new Set();
    known.add(handler);
    this.handlers.set(type, known);
  }

  getCastState(): string {
    return this.castState;
  }

  getCurrentSession(): FakeSession | null {
    return this.session;
  }

  reach(state: string): void {
    this.castState = state;
    this.emit(CONTEXT_EVENTS.CAST_STATE_CHANGED);
  }

  open(device: unknown): FakeSession {
    this.session = new FakeSession(device);
    this.castState = 'CONNECTED';
    this.emit(CONTEXT_EVENTS.SESSION_STATE_CHANGED);
    return this.session;
  }

  emit(type: string): void {
    for (const handler of this.handlers.get(type) ?? []) {
      handler();
    }
  }
}

function mediaNamespace() {
  return {
    DEFAULT_MEDIA_RECEIVER_APP_ID: 'CC1AD845',
    MediaInfo: FakeMediaInfo,
    LoadRequest: Named,
    GenericMediaMetadata: Named,
    Track: Named,
    EditTracksInfoRequest: Named,
    PlayRequest: Named,
    PauseRequest: Named,
    SeekRequest: Named,
    TrackType: { TEXT: 'TEXT', AUDIO: 'AUDIO', VIDEO: 'VIDEO' },
    TextTrackType: { SUBTITLES: 'SUBTITLES' },
    StreamType: { BUFFERED: 'BUFFERED' },
    HlsSegmentFormat: { FMP4: 'fmp4' },
    HlsVideoSegmentFormat: { FMP4: 'fmp4' },
    PlayerState: { IDLE: 'IDLE', PLAYING: 'PLAYING', PAUSED: 'PAUSED', BUFFERING: 'BUFFERING' },
    IdleReason: {
      FINISHED: 'FINISHED',
      ERROR: 'ERROR',
      CANCELLED: 'CANCELLED',
      INTERRUPTED: 'INTERRUPTED',
    },
  };
}

/** The globals `cast_sender.js` defines, as a page holds them, over one fake
 *  context a test drives: a device in reach, a session opening, a TV
 *  reporting. The SDK's classes keep what they were built with in `args`. */
export function fakeCastSdk() {
  const context = new FakeContext();
  const page = {
    cast: {
      framework: {
        CastContext: { getInstance: (): unknown => context },
        CastContextEventType: CONTEXT_EVENTS,
        SessionEventType: { MEDIA_SESSION },
        CastState: { NO_DEVICES_AVAILABLE: 'NO_DEVICES_AVAILABLE' },
      },
    },
    chrome: {
      cast: {
        AutoJoinPolicy: { ORIGIN_SCOPED: 'origin_scoped' },
        Image: Named,
        media: mediaNamespace(),
      },
    },
  };
  return { page, context };
}

export { FakeMedia, FakeMediaInfo, Named };
