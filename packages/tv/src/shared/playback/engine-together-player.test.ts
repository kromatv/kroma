import { describe, expect, it, vi } from 'vitest';
import { EngineTogetherPlayer } from './engine-together-player';
import type { EngineListeners, TvEngine } from './engine';

function fakeListeners(): EngineListeners {
  return {
    onTime: vi.fn(),
    onDuration: vi.fn(),
    onBuffered: vi.fn(),
    onPlay: vi.fn(),
    onPause: vi.fn(),
    onWaiting: vi.fn(),
    onPlaying: vi.fn(),
    onEnded: vi.fn(),
    onError: vi.fn(),
    onReady: vi.fn(),
  };
}

class StubEngine implements TvEngine {
  readonly kind = 'video';
  at = 0;
  paused = true;
  fineRate = true;
  readonly seeks: number[] = [];
  onSeek: (absSec: number) => void = () => undefined;

  play(): void {
    this.paused = false;
  }
  pause(): void {
    this.paused = true;
  }
  isPaused(): boolean {
    return this.paused;
  }
  position(): number {
    return this.at;
  }
  duration(): number {
    return 7200;
  }
  bufferedEnd(): number | null {
    return null;
  }
  seekTo(absSec: number): void {
    this.seeks.push(absSec);
    this.onSeek(absSec);
  }
  nudge(): void {}
  restart(): void {}
  setAudioRendition(): void {}
  canChangeRate(): boolean {
    return this.fineRate;
  }
  destroy(): void {}
}

class RatedEngine extends StubEngine {
  rate = 1;

  setRate(rate: number): void {
    this.rate = rate;
  }
}

interface Rig {
  engine: StubEngine;
  player: EngineTogetherPlayer;
  listeners: EngineListeners;
}

function rig(engine = new StubEngine()): Rig {
  const player = new EngineTogetherPlayer(() => engine);
  return { engine, player, listeners: player.listen(fakeListeners()) };
}

function outcome(seek: Promise<void>): Promise<string> {
  const pending = new Promise<string>((resolve) => {
    setTimeout(() => resolve('pending'), 0);
  });
  return Promise.race([
    seek.then(
      () => 'landed',
      (error: unknown) => String(error),
    ),
    pending,
  ]);
}

describe('EngineTogetherPlayer', () => {
  it('reports the engine position in milliseconds', () => {
    const { engine, player } = rig();
    engine.at = 12.5;

    expect(player.positionMs()).toBe(12_500);
  });

  it('reports zero with no engine', () => {
    const player = new EngineTogetherPlayer(() => null);

    expect(player.positionMs()).toBe(0);
  });

  it('plays the engine', () => {
    const { engine, player } = rig();

    player.play();

    expect(engine.paused).toBe(false);
  });

  it('pauses the engine', () => {
    const { engine, player } = rig();
    player.play();

    player.pause();

    expect(engine.paused).toBe(true);
  });

  it('does nothing on play and pause with no engine', () => {
    const player = new EngineTogetherPlayer(() => null);

    player.play();
    player.pause();

    expect(player.positionMs()).toBe(0);
  });

  it('can change the rate where the engine can', () => {
    const { player } = rig();

    expect(player.canChangeRate()).toBe(true);
  });

  it('cannot change the rate where the engine cannot', () => {
    const { engine, player } = rig();
    engine.fineRate = false;

    expect(player.canChangeRate()).toBe(false);
  });

  it('cannot change the rate with no engine', () => {
    const player = new EngineTogetherPlayer(() => null);

    expect(player.canChangeRate()).toBe(false);
  });

  it('hands the rate to the engine', () => {
    const engine = new RatedEngine();
    const { player } = rig(engine);

    player.setRate(1.05);

    expect(engine.rate).toBe(1.05);
  });

  it('ignores a rate the engine has no way to take', () => {
    const { player } = rig();

    expect(() => player.setRate(1.05)).not.toThrow();
  });

  it('ignores a rate with no engine', () => {
    const player = new EngineTogetherPlayer(() => null);

    expect(() => player.setRate(1.05)).not.toThrow();
  });

  it('seeks the engine in seconds', async () => {
    const { engine, player, listeners } = rig();

    const seek = player.seek(90_000);
    listeners.onReady();

    await expect(seek).resolves.toBeUndefined();
    expect(engine.seeks).toEqual([90]);
  });

  it('lands once the engine reports a time near the target', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onTime(90.4);

    await expect(outcome(seek)).resolves.toBe('landed');
  });

  it('lands on a time half a second past the target', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onTime(90.5);

    await expect(outcome(seek)).resolves.toBe('landed');
  });

  it('stays open on a time just over half a second short of the target', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onTime(89.4);

    await expect(outcome(seek)).resolves.toBe('pending');
  });

  it('stays open on a time far before the target', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onTime(10);

    await expect(outcome(seek)).resolves.toBe('pending');
  });

  it('stays open on a time far past the target', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onTime(120);

    await expect(outcome(seek)).resolves.toBe('pending');
  });

  it('ignores what the engine reports while its seek call runs', async () => {
    const { engine, player, listeners } = rig();
    engine.onSeek = (absSec) => {
      listeners.onTime(absSec);
      listeners.onReady();
    };

    const seek = player.seek(90_000);

    await expect(outcome(seek)).resolves.toBe('pending');
  });

  it('ignores what the engine reports while a later seek call runs', async () => {
    const { engine, player, listeners } = rig();
    const first = player.seek(10_000);
    engine.onSeek = () => {
      listeners.onReady();
    };

    player.seek(90_000).catch(() => undefined);

    await expect(outcome(first)).resolves.toBe('pending');
  });

  it('rejects a seek the engine fails on while its seek call runs', async () => {
    const { engine, player, listeners } = rig();
    engine.onSeek = () => {
      listeners.onError();
    };

    const seek = player.seek(90_000);

    await expect(outcome(seek)).resolves.toBe('Error: the engine failed');
  });

  it('lands on the first ready report after the seek', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onReady();

    await expect(outcome(seek)).resolves.toBe('landed');
  });

  it('lands on playing once the engine has waited', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);
    listeners.onWaiting();

    listeners.onPlaying();

    await expect(outcome(seek)).resolves.toBe('landed');
  });

  it('stays open on playing before the engine has waited', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onPlaying();

    await expect(outcome(seek)).resolves.toBe('pending');
  });

  it('stays open on a time near the target once the engine has waited', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);
    listeners.onWaiting();

    listeners.onTime(90);

    await expect(outcome(seek)).resolves.toBe('pending');
  });

  it('settles an earlier seek with the later one', async () => {
    const { player, listeners } = rig();
    const first = player.seek(10_000);
    player.seek(90_000).catch(() => undefined);

    listeners.onTime(90);

    await expect(outcome(first)).resolves.toBe('landed');
  });

  it('aims at the later target once seeks overlap', async () => {
    const { player, listeners } = rig();
    const first = player.seek(10_000);
    player.seek(90_000).catch(() => undefined);

    listeners.onTime(10);

    await expect(outcome(first)).resolves.toBe('pending');
  });

  it('forgets a wait that came before the later seek', async () => {
    const { player, listeners } = rig();
    player.seek(10_000).catch(() => undefined);
    listeners.onWaiting();
    const second = player.seek(90_000);

    listeners.onPlaying();

    await expect(outcome(second)).resolves.toBe('pending');
  });

  it('rejects a seek when the engine fails', async () => {
    const { player, listeners } = rig();
    const seek = player.seek(90_000);

    listeners.onError();

    await expect(outcome(seek)).resolves.toBe('Error: the engine failed');
  });

  it('rejects a seek the engine throws on, with what it threw', async () => {
    const { engine, player } = rig();
    const thrown = new Error('closed');
    engine.onSeek = () => {
      throw thrown;
    };

    const seek = player.seek(90_000);

    await expect(seek).rejects.toThrow('the engine refused the seek');
    await expect(seek).rejects.toHaveProperty('cause', thrown);
  });

  it('lands the next seek after the engine threw on one', async () => {
    const { engine, player, listeners } = rig();
    engine.onSeek = () => {
      throw new Error('closed');
    };
    player.seek(10_000).catch(() => undefined);
    engine.onSeek = () => undefined;
    const seek = player.seek(90_000);

    listeners.onReady();

    await expect(outcome(seek)).resolves.toBe('landed');
  });

  it('rejects a seek with no engine', async () => {
    const player = new EngineTogetherPlayer(() => null);

    const seek = player.seek(90_000);

    await expect(outcome(seek)).resolves.toBe('Error: no engine to seek');
  });

  it('rejects the open seek when destroyed', async () => {
    const { player } = rig();
    const seek = player.seek(90_000);

    player.destroy();

    await expect(outcome(seek)).resolves.toBe('Error: the player was destroyed');
  });

  it('refuses to seek once destroyed', async () => {
    const { engine, player } = rig();
    player.destroy();

    const seek = player.seek(90_000);

    await expect(outcome(seek)).resolves.toBe('Error: no engine to seek');
    expect(engine.seeks).toEqual([]);
  });

  it('passes each time report on to the listeners it wraps', () => {
    const inner = fakeListeners();
    const listeners = new EngineTogetherPlayer(() => null).listen(inner);

    listeners.onTime(42);

    expect(inner.onTime).toHaveBeenCalledWith(42);
  });

  it.each(['onWaiting', 'onPlaying', 'onReady', 'onError', 'onEnded'] as const)(
    'passes %s on to the listeners it wraps',
    (name) => {
      const inner = fakeListeners();
      const listeners = new EngineTogetherPlayer(() => null).listen(inner);

      listeners[name]();

      expect(inner[name]).toHaveBeenCalledOnce();
    },
  );
});
