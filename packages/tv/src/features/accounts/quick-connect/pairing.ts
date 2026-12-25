import type { KromaClient } from '@kromatv/client';
import type { AuthResult, QuickConnectInit } from '@kromatv/client/accounts';

const POLL_MS = 2500;
const RETRY_MS = 5000;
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
  private secret: string | undefined;
  private round = 0;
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
    this.round += 1;
    const init = await this.host.quickConnect.initiate(this.secret).catch(() => null);
    if (this.stopped) {
      return;
    }
    if (init) {
      this.show(init);
    } else {
      this.host.onUnavailable();
    }
    const again = init ? renewInMs(init.expiresInSec) : RETRY_MS;
    this.renewTimer = setTimeout(() => void this.renew(), again);
  }

  private show(init: QuickConnectInit): void {
    this.secret = init.secret;
    this.host.onCode(init);
    this.pollLater(init.secret);
  }

  private pollLater(secret: string): void {
    this.pollTimer = setTimeout(() => void this.poll(secret), POLL_MS);
  }

  private async poll(secret: string): Promise<void> {
    const { round } = this;
    const answer = await this.host.quickConnect.poll(secret).catch(() => null);
    if (this.stopped) {
      return;
    }
    if (answer?.status === 'authorized') {
      this.stop();
      this.host.onApproved(answer);
    } else if (round !== this.round) {
      return;
    } else if (answer?.status === 'expired') {
      await this.renew();
    } else {
      this.pollLater(secret);
    }
  }

  private disarm(): void {
    clearTimeout(this.pollTimer);
    clearTimeout(this.renewTimer);
  }
}

/** Shows a pairing code and asks about it until someone approves it, minting a
 * new one just before it lapses: the server only says a code has expired once
 * it is gone. A server that gives none is asked again every five seconds. The
 * returned function stops it. */
export function startPairing(host: PairingHost): () => void {
  const pairing = new Pairing(host);
  void pairing.renew();
  return pairing.stop;
}
