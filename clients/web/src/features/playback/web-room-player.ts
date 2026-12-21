import type { TogetherPlayer } from '@kromatv/core';
import type { VideoPlayback } from '#web/features/playback/video-engine';

const HAVE_FUTURE_DATA = 3;
const GIVE_UP_MS = 20_000;
const SETTLING = ['loadeddata', 'canplay', 'seeked', 'playing'] as const;

/** The parts of the web player a room drives: the transport the player's own
 * controls use, and the element it is playing on right now. */
export interface RoomTransport extends Pick<
  VideoPlayback,
  'getPosition' | 'play' | 'pause' | 'seekTo' | 'dur'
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

function aside(v: HTMLVideoElement, target: EventTarget | null): boolean {
  const unseen = document.hidden && document.pictureInPictureElement !== v;
  return target !== v || !v.isConnected || v.ended || unseen;
}

/** What the element now does: play or pause. */
export type RoomToggle = 'play' | 'pause';

const IDLE: RoomTransport = {
  video: () => null,
  getPosition: () => 0,
  dur: 0,
  play: () => undefined,
  pause: () => undefined,
  seekTo: () => 'none',
};

/** A {@link TogetherPlayer} over the web player, driven through the transport
 * `drive` last handed it. A seek goes through the player's own re-anchoring
 * seek and settles once the element that plays the target can play there, or
 * after 20 s; the rate is the element's, pitch kept. While the room plays, an
 * element that can play but sits paused, its play cut short by a load or a
 * re-anchored element that came up paused, is played again. `outside` tells a play or
 * pause the room asked for from one the person made without the player's
 * controls. */
export class WebRoomPlayer implements TogetherPlayer {
  private transport = IDLE;
  private wanted: RoomToggle | null = null;

  drive(transport: RoomTransport): void {
    this.transport = transport;
  }

  positionMs(): number {
    return this.transport.getPosition() * 1000;
  }

  play(): void {
    this.wanted = 'play';
    this.transport.play();
    void until(() => playable(this.transport.video(), null)).then(() => this.keepPlaying());
  }

  pause(): void {
    this.wanted = 'pause';
    this.transport.pause();
  }

  /** What the element now does, when a play or pause `event` on it leaves it
   * doing other than the room last asked: a media key, or the picture in
   * picture window. Null before the room asked anything, for another element,
   * at the end, and in a hidden tab outside picture in picture, where the
   * browser pauses on its own. */
  outside(event: Event): RoomToggle | null {
    const v = this.transport.video();
    if (v === null || this.wanted === null || aside(v, event.target)) {
      return null;
    }
    const now: RoomToggle = v.paused ? 'pause' : 'play';
    return now === this.wanted ? null : now;
  }

  seek(positionMs: number): Promise<void> {
    const from = this.transport.video();
    const route = this.transport.seekTo(positionMs / 1000);
    if (route === 'none') {
      return Promise.resolve();
    }
    const replaced = route === 'reanchor' ? from : null;
    return until(() => playable(this.transport.video(), replaced)).then(() => this.keepPlaying());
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

  endMs(): number | null {
    const { dur } = this.transport;
    return dur > 0 ? dur * 1000 : null;
  }

  private keepPlaying(): void {
    if (this.wanted === 'play' && this.transport.video()?.paused === true) {
      this.transport.play();
    }
  }
}
