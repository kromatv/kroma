import { Listeners, type TogetherPlayer } from '@kromatv/core';
import type { PlayerToggle, RoomReadiness } from '@kromatv/core/react';
import type { EngineListeners, TvEngine } from '#tv/shared/playback/engine';
import { EngineTogetherPlayer } from '#tv/shared/playback/engine-together-player';

const NEAR_SEC = 0.5;
const GIVE_UP_MS = 20_000;
const SETTLES_MS = 1000;
const HEARD_AFTER_MS = 250;
const END_SLACK_SEC = 2;

interface Opening {
  atSec: number;
  sinceMs: number;
}

/** What an engine is built with: where it starts, and what hears it. */
export interface EngineOpening {
  startSec: number;
  listeners: EngineListeners;
}

const UNREADY: RoomReadiness = { playable: false, stalled: false };

const doing = (engine: TvEngine): PlayerToggle => (engine.isPaused() ? 'pause' : 'play');

function atEnd(engine: TvEngine): boolean {
  const endSec = engine.duration();
  return endSec > 0 && engine.position() >= endSec - END_SLACK_SEC;
}

function obey(engine: TvEngine, wanted: PlayerToggle): void {
  if (doing(engine) === wanted) {
    return;
  }
  if (wanted === 'play') {
    engine.play();
  } else {
    engine.pause();
  }
}

function within(ms: number, landed: Promise<void>): Promise<void> {
  let limit: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => {
    limit = setTimeout(resolve, ms);
  });
  return Promise.race([landed, late]).finally(() => clearTimeout(limit));
}

/**
 * A {@link TogetherPlayer} over whichever engine a television plays a title
 * with, each one built through `open`. Until an engine can play, it is taken to
 * be where it was opened for, moving on while the room plays; a seek asked then
 * waits for it, and so do play and pause. An engine that starts, or stops, on
 * its own as it loads is put back to what the room last asked. A seek settles as
 * {@link EngineTogetherPlayer} says, or after 20 s. `readiness` and `subscribe`
 * are the shape `useSyncExternalStore` takes, a seek not counted as a stall.
 * `onToggle` hears a play or pause made on the engine without the player's
 * controls: the system's picture in picture window, for one. `duck` sets the
 * gain the film plays at, on this engine and on any built after it, where the
 * engine has one.
 */
export class TvRoomPlayer implements TogetherPlayer {
  private engine: TvEngine | null = null;
  private opening: Opening | null;
  private held: (() => void)[] = [];
  private wanted: PlayerToggle = 'pause';
  private buffering = false;
  private seeks = 0;
  private settledAtMs = 0;
  private heard: ReturnType<typeof setTimeout> | undefined;
  private shown = UNREADY;
  private gain = 1;
  private readonly watchers = new Listeners();
  private readonly toggles = new Listeners<PlayerToggle>();
  private readonly seeker = new EngineTogetherPlayer(() => this.engine);

  constructor(startSec: number) {
    this.opening = { atSec: startSec, sinceMs: Date.now() };
  }

  /** The engine `build` makes, given the listeners it must report to. */
  open(
    { startSec, listeners }: EngineOpening,
    build: (listeners: EngineListeners) => TvEngine | null,
  ): TvEngine | null {
    if (this.held.length === 0) {
      this.opening = { atSec: startSec, sinceMs: Date.now() };
    }
    this.buffering = false;
    this.engine = build(this.seeker.listen(this.listening(listeners)));
    this.engine?.setGain?.(this.gain);
    this.show();
    return this.engine;
  }

  positionMs(): number {
    if (this.opening) {
      return this.openingSec(this.opening) * 1000;
    }
    return this.seeker.positionMs();
  }

  play(): void {
    this.want('play');
  }

  pause(): void {
    this.want('pause');
  }

  seek(positionMs: number): Promise<void> {
    if (this.opening) {
      this.opening = { atSec: positionMs / 1000, sinceMs: Date.now() };
      return new Promise((resolve) => {
        this.held.push(resolve);
      });
    }
    return this.land(positionMs);
  }

  canChangeRate(): boolean {
    return this.seeker.canChangeRate();
  }

  setRate(rate: number): void {
    this.seeker.setRate(rate);
  }

  endMs(): number | null {
    const endSec = this.engine?.duration() ?? 0;
    return endSec > 0 ? endSec * 1000 : null;
  }

  /** Lets go of the engine, which its owner destroys, and of every seek still
   *  open. Another engine may be opened after. */
  close(): void {
    clearTimeout(this.heard);
    this.engine = null;
    this.seeker.abandon();
    this.letGo();
    this.show();
  }

  duck = (gain: number): void => {
    this.gain = gain;
    this.engine?.setGain?.(gain);
  };

  onToggle = (listener: (now: PlayerToggle) => void): (() => void) => this.toggles.add(listener);

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  readiness = (): RoomReadiness => this.shown;

  private openingSec({ atSec, sinceMs }: Opening): number {
    return this.wanted === 'play' ? atSec + (Date.now() - sinceMs) / 1000 : atSec;
  }

  private want(wanted: PlayerToggle): void {
    if (this.opening) {
      this.opening = { atSec: this.openingSec(this.opening), sinceMs: Date.now() };
    }
    this.wanted = wanted;
    if (this.engine && !this.opening) {
      obey(this.engine, wanted);
    }
  }

  private listening(listeners: EngineListeners): EngineListeners {
    return {
      ...listeners,
      onWaiting: () => {
        this.buffering = true;
        this.show();
        listeners.onWaiting();
      },
      onPlaying: () => {
        this.buffering = false;
        this.show();
        listeners.onPlaying();
      },
      onReady: () => {
        listeners.onReady();
        this.ready();
      },
      onPlay: () => {
        listeners.onPlay();
        this.toggled();
      },
      onPause: () => {
        listeners.onPause();
        this.toggled();
      },
    };
  }

  private ready(): void {
    const { engine } = this;
    if (!engine) {
      return;
    }
    this.settledAtMs = Date.now();
    this.putBack(engine);
    this.opened(engine);
    this.buffering = false;
    this.show();
  }

  private putBack(engine: TvEngine): void {
    if (!atEnd(engine)) {
      obey(engine, this.wanted);
    }
  }

  private opened(engine: TvEngine): void {
    const spot = this.opening;
    this.opening = null;
    if (!spot || this.held.length === 0) {
      return;
    }
    const off = Math.abs(engine.position() - spot.atSec) > NEAR_SEC;
    if (this.wanted === 'pause' && off) {
      const letGo = () => this.letGo();
      this.land(spot.atSec * 1000).then(letGo, letGo);
    } else {
      this.letGo();
    }
  }

  private letGo(): void {
    const held = this.held;
    this.held = [];
    for (const settle of held) {
      settle();
    }
  }

  private async land(positionMs: number): Promise<void> {
    this.seeks += 1;
    this.show();
    try {
      await within(GIVE_UP_MS, this.seeker.seek(positionMs));
    } finally {
      this.seeks -= 1;
      this.show();
    }
  }

  private toggled(): void {
    const { engine } = this;
    if (!engine || this.opening || doing(engine) === this.wanted) {
      return;
    }
    if (Date.now() - this.settledAtMs < SETTLES_MS) {
      this.putBack(engine);
      return;
    }
    clearTimeout(this.heard);
    this.heard = setTimeout(() => this.outside(), HEARD_AFTER_MS);
  }

  private outside(): void {
    const { engine } = this;
    if (!engine || this.opening || this.seeks > 0 || atEnd(engine)) {
      return;
    }
    const now = doing(engine);
    if (now !== this.wanted) {
      this.toggles.notify(now);
    }
  }

  private show(): void {
    const open = this.engine !== null && this.opening === null && this.seeks === 0;
    const playable = open && !this.buffering;
    const stalled = open && this.buffering;
    if (playable !== this.shown.playable || stalled !== this.shown.stalled) {
      this.shown = { playable, stalled };
      this.watchers.notify();
    }
  }
}
