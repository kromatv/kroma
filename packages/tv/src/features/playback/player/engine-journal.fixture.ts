import { afterEach, beforeEach, vi } from 'vitest';
import type { EngineListeners } from '#tv/shared/playback/engine';

const written = (value: unknown): string =>
  value === undefined ? 'undefined' : JSON.stringify(value);

/** Listeners that write each report into `journal` in the order it came: `onTime 42`. */
export function listenersInto(journal: string[]): EngineListeners {
  const note = (name: string) => (value?: number | null) => {
    journal.push(value === undefined ? name : `${name} ${value}`);
  };
  return {
    onTime: note('onTime'),
    onDuration: note('onDuration'),
    onBuffered: note('onBuffered'),
    onPlay: note('onPlay'),
    onPause: note('onPause'),
    onWaiting: note('onWaiting'),
    onPlaying: note('onPlaying'),
    onEnded: note('onEnded'),
    onError: note('onError'),
    onReady: note('onReady'),
    onAudioFilterUnavailable: note('onAudioFilterUnavailable'),
    onAspect: note('onAspect'),
    onSurfaceChange: note('onSurfaceChange'),
  };
}

/** `target`, writing every call it takes and every property set on it into
 * `journal`: `seekTo(30000)`, `volume = 1`. Callbacks are left out of a call. */
export function recordedInto<T extends object>(journal: string[], target: T): T {
  return new Proxy(target, {
    get: (on, key) => {
      const value: unknown = Reflect.get(on, key, on);
      if (typeof value !== 'function') {
        return value;
      }
      return (...args: unknown[]): unknown => {
        const said = args.filter((arg) => typeof arg !== 'function').map(written);
        journal.push(`${String(key)}(${said.join(', ')})`);
        return Reflect.apply(value, on, args);
      };
    },
    set: (on, key, value: unknown) => {
      journal.push(`${String(key)} = ${written(value)}`);
      return Reflect.set(on, key, value, on);
    },
  });
}

/** What was written into `journal` since it was last read. */
export function read(journal: string[]): string[] {
  return journal.splice(0);
}

/** Gives each test of the file a `fetch` whose answers wait: `answer` names the
 * start of the oldest master still waiting. */
export function holdMasterStarts() {
  const waiting: Array<(start: string) => void> = [];
  const fetch = () =>
    new Promise((resolve) => {
      waiting.push((start) => resolve({ status: 200, headers: { get: () => start } }));
    });
  beforeEach(() => {
    waiting.length = 0;
    vi.stubGlobal('fetch', fetch);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const answer = async (start: string) => {
    waiting.shift()?.(start);
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  };
  return { answer };
}
