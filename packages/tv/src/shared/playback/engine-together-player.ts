import type { TogetherPlayer } from '@kromatv/core';
import type { EngineListeners, TvEngine } from '#tv/shared/playback/engine';

const LANDED_SLACK_SEC = 0.5;

interface Settle {
  resolve: () => void;
  reject: (error: Error) => void;
}

interface PendingSeek {
  targetSec: number;
  waiting: boolean;
}

/**
 * Drives the engine `current` answers as a {@link TogetherPlayer}, in milliseconds.
 * Build every such engine with the listeners `listen` returns: a seek settles on
 * what they report after `seekTo` returns, the first `onReady` or time report
 * within half a second of the target, or once the engine has said `onWaiting`, its
 * next `onReady` or `onPlaying`. A later seek takes an earlier one with it. A seek
 * rejects on `onError`, on `destroy`, and with no engine.
 */
export class EngineTogetherPlayer implements TogetherPlayer {
  private readonly current: () => TvEngine | null;
  private pending: PendingSeek | null = null;
  private settles: Settle[] = [];
  private destroyed = false;

  constructor(current: () => TvEngine | null) {
    this.current = current;
  }

  listen(listeners: EngineListeners): EngineListeners {
    return {
      ...listeners,
      onTime: (sec) => {
        this.timed(sec);
        listeners.onTime(sec);
      },
      onWaiting: () => {
        this.waited();
        listeners.onWaiting();
      },
      onPlaying: () => {
        this.played();
        listeners.onPlaying();
      },
      onReady: () => {
        this.landed();
        listeners.onReady();
      },
      onError: () => {
        this.failed(new Error('the engine failed'));
        listeners.onError();
      },
    };
  }

  positionMs(): number {
    const engine = this.current();
    return engine ? engine.position() * 1000 : 0;
  }

  play(): void {
    this.current()?.play();
  }

  pause(): void {
    this.current()?.pause();
  }

  canChangeRate(): boolean {
    return this.current()?.canChangeRate() === true;
  }

  setRate(rate: number): void {
    this.current()?.setRate?.(rate);
  }

  seek(positionMs: number): Promise<void> {
    const engine = this.destroyed ? null : this.current();
    if (!engine) {
      return Promise.reject(new Error('no engine to seek'));
    }
    const targetSec = positionMs / 1000;
    const settled = new Promise<void>((resolve, reject) => {
      this.settles.push({ resolve, reject });
    });
    this.pending = null;
    try {
      engine.seekTo(targetSec);
      this.pending = { targetSec, waiting: false };
    } catch (error) {
      this.failed(new Error('the engine refused the seek', { cause: error }));
    }
    return settled;
  }

  destroy(): void {
    this.destroyed = true;
    this.failed(new Error('the player was destroyed'));
  }

  private timed(sec: number): void {
    const pending = this.pending;
    if (pending && !pending.waiting && Math.abs(sec - pending.targetSec) <= LANDED_SLACK_SEC) {
      this.landed();
    }
  }

  private waited(): void {
    if (this.pending) {
      this.pending.waiting = true;
    }
  }

  private played(): void {
    if (this.pending?.waiting) {
      this.landed();
    }
  }

  private landed(): void {
    if (this.pending) {
      this.pending = null;
      for (const settle of this.drain()) {
        settle.resolve();
      }
    }
  }

  private failed(error: Error): void {
    this.pending = null;
    for (const settle of this.drain()) {
      settle.reject(error);
    }
  }

  private drain(): Settle[] {
    const settles = this.settles;
    this.settles = [];
    return settles;
  }
}
