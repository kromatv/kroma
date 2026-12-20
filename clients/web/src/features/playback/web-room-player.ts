import type { TogetherPlayer } from '@kromatv/core';
import type { VideoPlayback } from '#web/features/playback/video-engine';

const HAVE_FUTURE_DATA = 3;
const GIVE_UP_MS = 20_000;
const SETTLING = ['loadeddata', 'canplay', 'seeked', 'playing'] as const;

/** The parts of the web player a room drives: the transport the player's own
 * controls use, and the element it is playing on right now. */
export interface RoomTransport extends Pick<
  VideoPlayback,
  'getPosition' | 'play' | 'pause' | 'seekTo'
> {
  video: () => HTMLVideoElement | null;
}

function playable(v: HTMLVideoElement | null, replaced: HTMLVideoElement | null): boolean {
  return v !== null && v !== replaced && !v.seeking && v.readyState >= HAVE_FUTURE_DATA;
}

function until(ready: () => boolean): Promise<void> {
  const settle = new AbortController();
  const { signal } = settle;
  const check = () => {
    if (ready()) {
      settle.abort();
    }
  };
  const limit = setTimeout(() => settle.abort(), GIVE_UP_MS);
  const done = new Promise<void>((resolve) => {
    signal.addEventListener('abort', () => {
      clearTimeout(limit);
      resolve();
    });
  });
  for (const type of SETTLING) {
    document.addEventListener(type, check, { capture: true, signal });
  }
  check();
  return done;
}

const IDLE: RoomTransport = {
  video: () => null,
  getPosition: () => 0,
  play: () => undefined,
  pause: () => undefined,
  seekTo: () => 'none',
};

/** A {@link TogetherPlayer} over the web player, driven through the transport
 * `drive` last handed it. A seek goes through the player's own re-anchoring
 * seek and settles once the element that plays the target can play there, or
 * after 20 s; the rate is the element's, pitch kept. */
export class WebRoomPlayer implements TogetherPlayer {
  private transport = IDLE;

  drive(transport: RoomTransport): void {
    this.transport = transport;
  }

  positionMs(): number {
    return this.transport.getPosition() * 1000;
  }

  play(): void {
    this.transport.play();
  }

  pause(): void {
    this.transport.pause();
  }

  seek(positionMs: number): Promise<void> {
    const from = this.transport.video();
    const route = this.transport.seekTo(positionMs / 1000);
    if (route === 'none') {
      return Promise.resolve();
    }
    const replaced = route === 'reanchor' ? from : null;
    return until(() => playable(this.transport.video(), replaced));
  }

  setRate(rate: number): void {
    const v = this.transport.video();
    if (v) {
      v.preservesPitch = true;
      v.playbackRate = rate;
    }
  }

  canChangeRate(): boolean {
    return true;
  }
}
