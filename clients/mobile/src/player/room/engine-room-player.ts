import type { RoomReadiness } from '@kromatv/core/react';
import { Listeners, type TogetherPlayer } from '@kromatv/core';
import type { VideoPlayer } from 'expo-video';
import type { Engine } from '#mobile/player/engine';

const NEAR_SEC = 0.5;
const GIVE_UP_MS = 20_000;
const LOAD_SETTLES_MS = 1000;
const END_SLACK_SEC = 2;

/** The parts of the phone's engine a room reads and drives, as one render saw them. */
export type RoomEngine = Pick<
  Engine,
  'cur' | 'dur' | 'ready' | 'waiting' | 'playing' | 'togglePlay' | 'seekTo' | 'positionSec'
> & {
  player: Pick<VideoPlayer, 'playing' | 'pause' | 'playbackRate' | 'preservesPitch' | 'volume'>;
};

/** What the engine now does: play or pause. */
export type RoomToggle = 'play' | 'pause';

interface PendingSeek {
  targetSec: number;
  reloaded: boolean;
  done: () => void;
  limit: ReturnType<typeof setTimeout>;
}

const UNREADY: RoomReadiness = { playable: false, stalled: false };

function quietly<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

function readinessOf(engine: RoomEngine | null, seek: PendingSeek | null): RoomReadiness {
  if (!engine?.ready) {
    return UNREADY;
  }
  return { playable: !engine.waiting, stalled: engine.waiting && seek === null };
}

function steadyPair(before: RoomEngine, now: RoomEngine): boolean {
  return before.ready && !before.waiting && !now.waiting;
}

function atEnd({ cur, dur }: RoomEngine): boolean {
  return dur !== 0 && cur >= dur - END_SLACK_SEC;
}

/**
 * A {@link TogetherPlayer} over the phone's engine, driven with the engine each
 * time the player draws. A seek goes through the engine's own seek and settles
 * once the engine can play near the target, or can play at all after the seek
 * re-anchored it, or after 20 s; the rate is the native player's, pitch kept.
 * `readiness` and `subscribe` are the shape `useSyncExternalStore` takes, a
 * stall during a seek not counted. `onToggle` hears a play or pause the person
 * made outside the player's controls: the engine starting or stopping between
 * two steady draws against what the room last asked, but at a load that just
 * opened, during a seek and at the end. `duck` sets the gain the film plays at,
 * on this engine and on any that takes over from it.
 */
export class EngineRoomPlayer implements TogetherPlayer {
  private engine: RoomEngine | null = null;
  private wanted: RoomToggle | null = null;
  private seeking: PendingSeek | null = null;
  private loadedAtMs = Number.NEGATIVE_INFINITY;
  private shown = UNREADY;
  private gain = 1;
  private readonly watchers = new Listeners();
  private readonly toggles = new Set<(now: RoomToggle) => void>();

  drive(engine: RoomEngine | null): void {
    const before = this.engine;
    this.engine = engine;
    if (engine) {
      this.heard(before, engine);
    }
    if (engine?.player !== before?.player) {
      this.sound();
    }
    this.show();
  }

  positionMs(): number {
    const engine = this.engine;
    if (!engine) {
      return 0;
    }
    return (engine.ready ? engine.positionSec() : engine.cur) * 1000;
  }

  play(): void {
    this.wanted = 'play';
    const engine = this.engine;
    if (engine && !quietly(() => engine.player.playing, engine.playing)) {
      engine.togglePlay();
    }
  }

  pause(): void {
    this.wanted = 'pause';
    const engine = this.engine;
    if (engine) {
      quietly(() => engine.player.pause(), undefined);
    }
  }

  seek(positionMs: number): Promise<void> {
    const engine = this.engine;
    if (!engine) {
      return Promise.resolve();
    }
    this.settle();
    return new Promise((done) => {
      const targetSec = positionMs / 1000;
      const limit = setTimeout(() => this.settle(), GIVE_UP_MS);
      this.seeking = { targetSec, reloaded: false, done, limit };
      engine.seekTo(targetSec);
      this.show();
    });
  }

  setRate(rate: number): void {
    const player = this.engine?.player;
    quietly(() => {
      if (player) {
        player.preservesPitch = true;
        player.playbackRate = rate;
      }
    }, undefined);
  }

  canChangeRate(): boolean {
    return true;
  }

  endMs(): number | null {
    const dur = this.engine?.dur ?? 0;
    return dur > 0 ? dur * 1000 : null;
  }

  onToggle(listener: (now: RoomToggle) => void): () => void {
    this.toggles.add(listener);
    return () => this.toggles.delete(listener);
  }

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  duck = (gain: number): void => {
    this.gain = gain;
    this.sound();
  };

  readiness = (): RoomReadiness => this.shown;

  private heard(before: RoomEngine | null, now: RoomEngine): void {
    if (!now.ready) {
      if (this.seeking) {
        this.seeking.reloaded = true;
      }
      return;
    }
    if (before && !before.ready) {
      this.opened();
    }
    this.landed(now);
    if (before) {
      this.toggled(before, now);
    }
  }

  private opened(): void {
    this.loadedAtMs = Date.now();
    if (this.wanted === 'pause') {
      this.pause();
    } else if (this.wanted === 'play') {
      this.play();
    }
  }

  private landed(now: RoomEngine): void {
    const seeking = this.seeking;
    if (!seeking || now.waiting) {
      return;
    }
    if (seeking.reloaded || Math.abs(now.cur - seeking.targetSec) <= NEAR_SEC) {
      this.settle();
    }
  }

  private settle(): void {
    const seeking = this.seeking;
    if (seeking) {
      this.seeking = null;
      clearTimeout(seeking.limit);
      seeking.done();
      this.show();
    }
  }

  private toggled(before: RoomEngine, now: RoomEngine): void {
    if (before.playing === now.playing || this.unheard(before, now)) {
      return;
    }
    const toggle: RoomToggle = now.playing ? 'play' : 'pause';
    if (this.wanted !== null && toggle !== this.wanted) {
      for (const listener of this.toggles) {
        listener(toggle);
      }
    }
  }

  private unheard(before: RoomEngine, now: RoomEngine): boolean {
    const settling = Date.now() - this.loadedAtMs < LOAD_SETTLES_MS;
    return settling || this.seeking !== null || !steadyPair(before, now) || atEnd(now);
  }

  private sound(): void {
    const player = this.engine?.player;
    quietly(() => {
      if (player) {
        player.volume = this.gain;
      }
    }, undefined);
  }

  private show(): void {
    const next = readinessOf(this.engine, this.seeking);
    if (next.playable !== this.shown.playable || next.stalled !== this.shown.stalled) {
      this.shown = next;
      this.watchers.notify();
    }
  }
}
