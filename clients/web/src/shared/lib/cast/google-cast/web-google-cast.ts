import {
  type GoogleCastBridge,
  type GoogleCastDevice,
  type GoogleCastLoad,
  type GoogleCastSnapshot,
  Listeners,
} from '@kromatv/core';
import {
  type CastSdk,
  MediaSessionEvent,
  ReceiverData,
  SdkContext,
  SdkMedia,
  SdkSession,
} from './cast-sdk';
import { loadRequestOf } from './media-request';
import { mediaStatusOf } from './media-status';

type Order = (media: SdkMedia, done: () => void, failed: (error: unknown) => void) => void;

const NOTHING: GoogleCastSnapshot = { available: false, devices: [], connected: null, media: null };

function nameOf(friendlyName: string): string {
  try {
    return decodeURIComponent(friendlyName);
  } catch {
    return friendlyName;
  }
}

function deviceOf(receiver: unknown): GoogleCastDevice {
  const parsed = ReceiverData.safeParse(receiver);
  if (!parsed.success) {
    return { id: 'cast', name: '', model: null };
  }
  return { id: parsed.data.label, name: nameOf(parsed.data.friendlyName), model: null };
}

function refused(error: unknown): boolean {
  return error !== null && error !== undefined;
}

function castFailure(error: unknown): Error {
  return new Error('The Cast SDK refused the order', { cause: error });
}

class WebGoogleCast implements GoogleCastBridge {
  private readonly sdk: CastSdk;
  private readonly context: SdkContext;
  private readonly listeners = new Listeners();
  private readonly items = new Map<string, string>();
  private current: GoogleCastSnapshot = NOTHING;
  private session: SdkSession | null = null;
  private media: SdkMedia | null = null;

  constructor(sdk: CastSdk, context: SdkContext) {
    this.sdk = sdk;
    this.context = context;
    const events = sdk.framework.CastContextEventType;
    context.addEventListener(events.CAST_STATE_CHANGED, () => this.redraw());
    context.addEventListener(events.SESSION_STATE_CHANGED, () => this.follow());
    this.follow();
  }

  snapshot(): GoogleCastSnapshot {
    return this.current;
  }

  readonly subscribe = this.listeners.add;

  connect(): Promise<boolean> {
    return this.context.requestSession().then(
      (error) => {
        this.follow();
        return !refused(error) && this.session !== null;
      },
      () => false,
    );
  }

  end(): Promise<void> {
    this.context.endCurrentSession(true);
    this.follow();
    return Promise.resolve();
  }

  async load(request: GoogleCastLoad): Promise<void> {
    const session = this.session;
    if (!session) {
      throw new Error('No Cast session is open');
    }
    this.items.set(request.url, request.itemId);
    const error = await session.loadMedia(loadRequestOf(this.sdk, request));
    if (refused(error)) {
      throw castFailure(error);
    }
    this.watch(session.getMediaSession());
  }

  play(): Promise<void> {
    const { media } = this.sdk.chrome;
    return this.order((on, done, failed) => on.play(new media.PlayRequest(), done, failed));
  }

  pause(): Promise<void> {
    const { media } = this.sdk.chrome;
    return this.order((on, done, failed) => on.pause(new media.PauseRequest(), done, failed));
  }

  seek(positionSec: number): Promise<void> {
    const request = new this.sdk.chrome.media.SeekRequest();
    request.currentTime = positionSec;
    return this.order((on, done, failed) => on.seek(request, done, failed));
  }

  setActiveTracks(ids: number[]): Promise<void> {
    const request = new this.sdk.chrome.media.EditTracksInfoRequest(ids);
    return this.order((on, done, failed) => on.editTracksInfo(request, done, failed));
  }

  private order(send: Order): Promise<void> {
    const media = this.media;
    if (!media) {
      return Promise.reject(new Error('Nothing plays on the Cast device'));
    }
    return new Promise((resolve, reject) => {
      send(media, resolve, (error) => reject(castFailure(error)));
    });
  }

  private readonly onMediaSession = (event: unknown): void => {
    const parsed = MediaSessionEvent.safeParse(event);
    if (parsed.success) {
      this.watch(parsed.data.mediaSession);
    }
  };

  private readonly onMediaUpdate = (alive: unknown): void => {
    this.redraw();
    if (alive === false) {
      this.watch(null);
    }
  };

  private follow(): void {
    const parsed = SdkSession.safeParse(this.context.getCurrentSession());
    const session = parsed.success ? parsed.data : null;
    if (session !== this.session) {
      const type = this.sdk.framework.SessionEventType.MEDIA_SESSION;
      this.session?.removeEventListener(type, this.onMediaSession);
      this.session = session;
      session?.addEventListener(type, this.onMediaSession);
      this.watch(session?.getMediaSession() ?? null);
    }
    this.redraw();
  }

  private watch(value: unknown): void {
    const parsed = SdkMedia.safeParse(value);
    const media = parsed.success ? parsed.data : null;
    if (media !== this.media) {
      this.media?.removeUpdateListener(this.onMediaUpdate);
      this.media = media;
      media?.addUpdateListener(this.onMediaUpdate);
    }
    this.redraw();
  }

  private redraw(): void {
    const next = this.read();
    if (JSON.stringify(next) === JSON.stringify(this.current)) {
      return;
    }
    this.current = next;
    this.listeners.notify();
  }

  private read(): GoogleCastSnapshot {
    const { sdk, session, media } = this;
    const itemOf = (contentId: string) => this.items.get(contentId) ?? null;
    return {
      available: this.context.getCastState() !== sdk.framework.CastState.NO_DEVICES_AVAILABLE,
      devices: [],
      connected: session ? deviceOf(session.getCastDevice()) : null,
      media: media ? mediaStatusOf(sdk.chrome.media, media, itemOf) : null,
    };
  }
}

/** A Google Cast bridge over the Web Sender SDK, set up for the Default Media
 *  Receiver and to rejoin a session this origin left open. A browser lists no
 *  devices: `connect` opens its own chooser, from inside the press. Null when
 *  the SDK's context is not shaped as documented. */
export function createWebGoogleCast(sdk: CastSdk): GoogleCastBridge | null {
  const parsed = SdkContext.safeParse(sdk.framework.CastContext.getInstance());
  if (!parsed.success) {
    return null;
  }
  parsed.data.setOptions({
    receiverApplicationId: sdk.chrome.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
    autoJoinPolicy: sdk.chrome.AutoJoinPolicy.ORIGIN_SCOPED,
  });
  return new WebGoogleCast(sdk, parsed.data);
}
