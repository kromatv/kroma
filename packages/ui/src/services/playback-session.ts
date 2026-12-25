import { KromaApiError, type KromaClient } from '@kromatv/client';
import { type PlaybackPing, PlaybackSessionId } from '@kromatv/client/playback';

type Playback = Pick<KromaClient['playback'], 'ping' | 'stop'>;

/** What one beat says of the playback, without the session it belongs to. */
export type PlaybackReport = Omit<PlaybackPing, 'sessionId'>;

interface SentBeat {
  at: number;
  positionMs: number;
  settled: Promise<void>;
}

const SERVER_TTL_MS = 30_000;

/** Names one row of the server's list. It has to be unique, not secret: the
 *  server only ends a session for the account that owns it. */
export function playbackSessionId(prefix: string, owner: string): PlaybackSessionId {
  const mount = owner.replace(/[^a-z0-9]/gi, '');
  return PlaybackSessionId.parse(`${prefix}-${Date.now().toString(36)}-${mount}`);
}

/** Whether the server refused a beat because an administrator stopped the session. */
export function isStoppedByServer(error: unknown): boolean {
  return error instanceof KromaApiError && error.status === 410;
}

function isWorthSending(last: SentBeat | null, at: number, report: PlaybackReport): boolean {
  const open = last !== null && at - last.at < SERVER_TTL_MS;
  return open || (report.state === 'playing' && report.positionMs !== last?.positionMs);
}

/**
 * One viewing in the server's list of what is playing now. It opens on the
 * first beat that finds the picture moving, so a surface that never plays opens
 * none, and it ends once: `onTerminated` hears it when the server ended it.
 */
export class PlaybackSession {
  readonly id: PlaybackSessionId;
  private readonly onTerminated: (message: string) => void;
  private terminated = false;
  private last: SentBeat | null = null;

  constructor(id: PlaybackSessionId, onTerminated: (message: string) => void) {
    this.id = id;
    this.onTerminated = onTerminated;
  }

  /** Tells the server where the playback is. The server drops a session it has
   *  not heard from for 30 seconds, so a later beat is only sent when the title
   *  plays and the playhead moved: anything else would log the same viewing again. */
  beat(playback: Playback, read: () => PlaybackReport): void {
    if (this.terminated) {
      return;
    }
    const report = read();
    const at = Date.now();
    if (isWorthSending(this.last, at, report)) {
      const ping = playback.ping({ sessionId: this.id, ...report });
      const settled = ping.catch((error: unknown) => this.refused(error));
      this.last = { at, positionMs: report.positionMs, settled };
    }
  }

  terminate(message: string): void {
    if (!this.terminated) {
      this.terminated = true;
      this.onTerminated(message);
    }
  }

  /** Ends an opened session once its last beat has landed: a stop that
   *  overtakes the beat ends nothing, and the beat then opens it again. */
  close(playback: Playback): void {
    const stop = () => {
      playback.stop(this.id).catch(() => undefined);
    };
    if (this.last && !this.terminated) {
      void this.last.settled.then(stop, stop);
    }
  }

  private refused(error: unknown): void {
    if (isStoppedByServer(error)) {
      this.terminate('');
    }
  }
}
