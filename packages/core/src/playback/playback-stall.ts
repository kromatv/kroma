import { STALL_POLL_MS, type StallSample, type StallStep, stallWatch } from './stall-watch';

// A restart costs the server a new ffmpeg.
const RESTART_COOLDOWN_MS = 30_000;

/**
 * Whatever is playing, as a stall driver needs it: one sample per poll, and one
 * way to carry out each rung of the ladder. `sample` answers `null` where there
 * is nothing to read yet, or where the backend reports no buffered range and so
 * cannot tell a stall from an honest rebuffer. `recover` answers `false` when it
 * has no recovery of its own and the driver should restart instead.
 */
export interface StallTarget {
  sample(): StallSample | null;
  nudge(): void;
  recover(): boolean;
  restart(): void;
}

/**
 * Polls `target` every [`STALL_POLL_MS`] and works a stuck playhead back up the
 * ladder, holding a restart to one per 30 seconds. `onStalled` is handed whether
 * the playhead is stuck with something left to play, which is what the chrome
 * shows as buffering. Returns the stop function.
 */
export function driveStallRecovery(
  target: StallTarget,
  onStalled: (stalled: boolean) => void,
): () => void {
  const watch = stallWatch();
  const climb = ladderOf(target);

  const id = setInterval(() => {
    const sample = target.sample();
    if (!sample) {
      return;
    }
    const now = Date.now();
    const { step, stalled } = watch.observe(sample, now);
    onStalled(stalled);
    if (step) {
      climb(step, now);
    }
  }, STALL_POLL_MS);

  return () => {
    clearInterval(id);
    onStalled(false);
  };
}

function ladderOf(target: StallTarget): (step: StallStep, nowMs: number) => void {
  let restartedAt = 0;
  return (step, nowMs) => {
    if (step === 'nudge') {
      target.nudge();
      return;
    }
    if (step === 'recover' && target.recover()) {
      return;
    }
    if (nowMs - restartedAt >= RESTART_COOLDOWN_MS) {
      restartedAt = nowMs;
      target.restart();
    }
  };
}

const RECOVERY_WINDOW_MS = 60_000;
const MAX_RECOVERIES = 2;

/** The Shaka slice a stall recovery drives. */
export interface ShakaRecoverable {
  retryStreaming(retryDelaySeconds?: number): boolean;
}

/**
 * The MSE recovery rung, for whichever engine is attached: ask Shaka to retry
 * the stream, else ask hls.js to recover its media error. `false` where neither
 * is attached and the caller should reach for a fresh source instead.
 */
export function recoverMse(
  shaka: ShakaRecoverable | null,
  hls: Pick<HlsInstanceLike, 'recoverMediaError'> | null,
): boolean {
  if (shaka) {
    return shaka.retryStreaming();
  }
  if (!hls) {
    return false;
  }
  hls.recoverMediaError();
  return true;
}

export interface HlsClassLike {
  Events: { ERROR: string };
  ErrorTypes: { NETWORK_ERROR: string; MEDIA_ERROR: string };
}

export interface HlsInstanceLike {
  on(
    event: string,
    listener: (
      event: string,
      data: { type: string; fatal: boolean; response?: { code?: number } },
    ) => void,
  ): void;
  startLoad(): void;
  recoverMediaError(): void;
}

/** What a server's refusal to hand over a stream amounts to. */
export type StreamRefusal = 'denied' | 'missing';

/** The refusal an HTTP status is, or null for one a retry may still get past. */
export function streamRefusal(status: number): StreamRefusal | null {
  if (status === 401 || status === 403) {
    return 'denied';
  }
  if (status === 404 || status === 410) {
    return 'missing';
  }
  return null;
}

function recoveryTries(): (failure: string) => boolean {
  const taken = new Map<string, number>();
  let last = 0;
  return (failure) => {
    const now = Date.now();
    if (now - last > RECOVERY_WINDOW_MS) {
      taken.clear();
    }
    last = now;
    const tries = (taken.get(failure) ?? 0) + 1;
    taken.set(failure, tries);
    return tries <= MAX_RECOVERIES;
  };
}

/**
 * Recover the fatal errors hls.js hands back to its caller. Its own action for a
 * stalled buffer is to do nothing, so an unhandled `bufferStalledError` is a
 * frozen picture over a full buffer, permanently. `onGiveUp` runs once the same
 * class of failure has survived `MAX_RECOVERIES` attempts inside a minute. A
 * request the server refused (see `streamRefusal`) goes to `onRefused` instead,
 * since reloading it would only be refused again.
 */
export function attachHlsRecovery(
  hlsClass: HlsClassLike,
  hls: HlsInstanceLike,
  onGiveUp: () => void,
  onRefused?: (status: number) => void,
): void {
  const mayRecover = recoveryTries();
  const recoveries = new Map([
    [hlsClass.ErrorTypes.NETWORK_ERROR, () => hls.startLoad()],
    [hlsClass.ErrorTypes.MEDIA_ERROR, () => hls.recoverMediaError()],
  ]);

  hls.on(hlsClass.Events.ERROR, (_event, data) => {
    if (!data.fatal) {
      return;
    }
    const status = data.response?.code;
    if (onRefused && status !== undefined && streamRefusal(status)) {
      onRefused(status);
      return;
    }
    const recover = mayRecover(data.type) ? recoveries.get(data.type) : undefined;
    (recover ?? onGiveUp)();
  });
}
