import type { KromaClient } from '@kromatv/client';
import type { AuthResult, PairingStatus, QuickConnectInit } from '@kromatv/client/accounts';

const POLL_MS = 2500;
const EXPIRY_MARGIN_SEC = 5;

export interface PairingHost {
  quickConnect: Pick<KromaClient['accounts']['quickConnect'], 'initiate' | 'poll'>;
  onCode: (init: QuickConnectInit) => void;
  onApproved: (result: AuthResult) => void;
  onUnavailable: () => void;
}

function renewInMs(expiresInSec: number): number {
  const marginSec = Math.min(EXPIRY_MARGIN_SEC, Math.floor(expiresInSec / 2));
  return Math.max(1000, (expiresInSec - marginSec) * 1000);
}

class Pairing {
  private secret = '';
  private stopped = false;
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  private renewTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly host: PairingHost) {}

  readonly stop = (): void => {
    this.stopped = true;
    this.disarm();
  };

  /** Hands the outgoing secret over, so the server revokes it instead of
   * leaving it approvable until it lapses. */
  async renew(): Promise<void> {
    this.disarm();
    try {
      const init = await this.host.quickConnect.initiate(this.secret || undefined);
      if (!this.stopped) {
        this.show(init);
      }
    } catch {
      if (!this.stopped) {
        this.host.onUnavailable();
      }
    }
  }

  private show(init: QuickConnectInit): void {
    this.secret = init.secret;
    this.host.onCode(init);
    this.renewTimer = setTimeout(() => void this.renew(), renewInMs(init.expiresInSec));
    this.pollLater();
  }

  private pollLater(): void {
    this.pollTimer = setTimeout(() => void this.poll(), POLL_MS);
  }

  private async poll(): Promise<void> {
    const answer = await this.ask();
    if (this.stopped) {
      return;
    }
    if (answer?.status === 'authorized') {
      this.disarm();
      this.host.onApproved(answer);
    } else if (answer?.status === 'expired') {
      void this.renew();
    } else {
      this.pollLater();
    }
  }

  private async ask(): Promise<PairingStatus | null> {
    try {
      return await this.host.quickConnect.poll(this.secret);
    } catch {
      return null;
    }
  }

  private disarm(): void {
    clearTimeout(this.pollTimer);
    clearTimeout(this.renewTimer);
  }
}

/** Shows a pairing code and asks about it until someone approves it, minting a
 * new one just before it lapses: the server only says a code has expired once
 * it is gone. The returned function stops it. */
export function startPairing(host: PairingHost): () => void {
  const pairing = new Pairing(host);
  void pairing.renew();
  return pairing.stop;
}
