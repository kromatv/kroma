import { KromaApiError } from '@kromatv/client';
import { onlineManager } from '@tanstack/react-query';

/** What watching a server needs from the phone. */
export interface ReachPlatform {
  probe(signal: AbortSignal): Promise<unknown>;
  connected(): Promise<boolean>;
  onNetwork(listener: (connected: boolean) => void): () => void;
  onForeground(listener: () => void): () => void;
}

/** A watch on whether the signed-in server answers. `suspect` asks again after
 *  a failed read, `recheck` asks now. */
export interface ServerReach {
  suspect(error: unknown): void;
  recheck(): void;
  stop(): void;
}

const GATEWAY = new Set([502, 503, 504, 521, 522, 523, 524, 530]);
const PROBE_TIMEOUT_MS = 4000;
const RETRY_MS = [5000, 15_000, 30_000, 60_000];

/** True for a failure that says nothing reached the server: the request never
 *  left the phone, or a proxy in front of the server found it gone. */
export function isUnreachable(error: unknown): boolean {
  if (error instanceof KromaApiError) {
    return GATEWAY.has(error.status);
  }
  return error instanceof TypeError;
}

class ReachWatch implements ServerReach {
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private probing = false;
  private stopped = false;
  private unsubscribe: Array<() => void> = [];

  constructor(private readonly platform: ReachPlatform) {}

  listen(): this {
    const { platform } = this;
    this.unsubscribe = [
      platform.onNetwork((connected) => (connected ? this.recheck() : this.unplugged())),
      platform.onForeground(() => this.backInFront()),
    ];
    void platform.connected().then((connected) => (connected ? this.recheck() : this.unplugged()));
    return this;
  }

  suspect(error: unknown): void {
    if (isUnreachable(error)) {
      this.recheck();
    }
  }

  recheck(): void {
    if (!this.probing && !this.stopped) {
      void this.probe();
    }
  }

  stop(): void {
    this.stopped = true;
    this.wait();
    for (const stop of this.unsubscribe) {
      stop();
    }
    onlineManager.setOnline(true);
  }

  private backInFront(): void {
    if (!onlineManager.isOnline()) {
      this.recheck();
    }
  }

  private async probe(): Promise<void> {
    this.probing = true;
    const abort = new AbortController();
    const deadline = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
    const reached = await this.platform.probe(abort.signal).then(
      () => true,
      () => false,
    );
    clearTimeout(deadline);
    this.probing = false;
    if (this.stopped) {
      return;
    }
    if (reached) {
      this.reached();
    } else {
      this.missed();
    }
  }

  private reached(): void {
    this.wait();
    this.failures = 0;
    onlineManager.setOnline(true);
  }

  private missed(): void {
    this.wait();
    this.failures += 1;
    onlineManager.setOnline(false);
    const delay = RETRY_MS[Math.min(this.failures, RETRY_MS.length) - 1];
    this.timer = setTimeout(() => this.recheck(), delay);
  }

  private unplugged(): void {
    if (!this.stopped) {
      this.wait();
      onlineManager.setOnline(false);
    }
  }

  private wait(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}

/** Drives TanStack Query's online flag from the server itself, not from the
 *  phone's radio: a plane's Wi-Fi is a network that reaches nothing. While the
 *  flag is down, reads pause instead of failing and the screens draw what the
 *  phone kept. The server is asked as the watch starts. The flag comes back up
 *  when it answers a probe, asked again on a network change, on coming back to
 *  the foreground, and on a backoff. */
export function watchServerReach(platform: ReachPlatform): ServerReach {
  return new ReachWatch(platform).listen();
}
