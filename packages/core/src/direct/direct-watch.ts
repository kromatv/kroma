import type { KromaClient } from '@kromatv/client';
import type { DirectOffer } from '@kromatv/client/server';
import { askDirectOffer, connectDirect, type DirectOutcome, lanRoutes } from './connect-direct';
import { later, type Timers } from './recheck-timer';

const RECHECK_MS = 5 * 60_000;
const AWAY_MS = 60_000;
const PROMPT_TIMEOUT_MS = 60_000;

/** Whether this app may reach its own network unprompted. A browser page on the
 * open web answers from its `local-network` permission; anything else is `free`. */
export type LanPermission = 'free' | 'granted' | 'prompt' | 'denied' | 'unsupported';

export interface DirectConnectionOptions {
  fetch: typeof globalThis.fetch;
  permission?: () => Promise<LanPermission>;
  timeoutMs?: number;
  promptTimeoutMs?: number;
  recheckMs?: number;
  awayMs?: number;
  now?: () => number;
  timers?: Timers;
  onChange?: (state: DirectState) => void;
}

/** The direct base in use, if any, and whether a route was offered on this
 * network with only the person's permission missing (`askable`): what a
 * browser shows its offer on. */
export interface DirectState {
  route?: string;
  askable: boolean;
}

const mayProbeHouse = (permission: LanPermission, { sameNetwork }: DirectOffer): boolean =>
  permission === 'free' || (permission === 'granted' && sameNetwork);

/** What one client's direct route is kept by: who is signed in, how long the
 * app was away, and the last offer the server made. */
export class DirectWatch {
  private readonly client: KromaClient;
  private readonly options: DirectConnectionOptions;
  private readonly unsubscribe: () => void;
  private isSignedIn = false;
  private isStopped = false;
  private isAsking = false;
  private isAskable = false;
  private awaySince: number | undefined;
  private offer: DirectOffer | undefined;
  private cancelRecheck: () => void = () => undefined;

  constructor(client: KromaClient, options: DirectConnectionOptions) {
    this.client = client;
    this.options = options;
    this.unsubscribe = client.route.subscribe(() => {
      this.emit();
      this.schedule();
    });
  }

  state(): DirectState {
    return { route: this.client.route.direct(), askable: this.isAskable };
  }

  setSignedIn(isSignedIn: boolean): void {
    if (isSignedIn === this.isSignedIn) {
      return;
    }
    this.isSignedIn = isSignedIn;
    if (isSignedIn) {
      void this.recheck();
    } else {
      this.forget();
    }
  }

  setForeground(inFront: boolean): void {
    const now = (this.options.now ?? Date.now)();
    if (!inFront) {
      this.awaySince ??= now;
      return;
    }
    const away = now - (this.awaySince ?? now);
    this.awaySince = undefined;
    if (away >= (this.options.awayMs ?? AWAY_MS)) {
      void this.recheck();
    }
  }

  async recheck(): Promise<void> {
    if (this.isIdle || this.isAsking) {
      return;
    }
    this.isAsking = true;
    try {
      await this.ask();
    } finally {
      this.isAsking = false;
      this.emit();
      this.schedule();
    }
  }

  async connectNow(): Promise<DirectOutcome> {
    if (this.isIdle || !this.offer) {
      return { kind: 'unknown' };
    }
    const outcome = await connectDirect(this.client, {
      fetch: this.options.fetch,
      timeoutMs: this.options.promptTimeoutMs ?? PROMPT_TIMEOUT_MS,
      through: 'house',
      routesFrom: this.offer,
    });
    if (outcome.kind === 'direct') {
      this.isAskable = false;
    }
    this.emit();
    return outcome;
  }

  stop(): void {
    this.isStopped = true;
    this.cancelRecheck();
    this.unsubscribe();
  }

  private get isIdle(): boolean {
    return !this.isSignedIn || this.isStopped;
  }

  private emit(): void {
    this.options.onChange?.(this.state());
  }

  private forget(): void {
    this.isAskable = false;
    this.offer = undefined;
    this.client.route.drop();
    this.schedule();
    this.emit();
  }

  private schedule(): void {
    this.cancelRecheck();
    if (this.isIdle || this.client.route.direct()) {
      return;
    }
    const { recheckMs = RECHECK_MS, timers } = this.options;
    this.cancelRecheck = later(() => void this.recheck(), recheckMs, timers);
  }

  private async ask(): Promise<void> {
    const offer = await askDirectOffer(this.client);
    if (!offer || this.isIdle) {
      return;
    }
    this.offer = offer;
    const permission = (await this.options.permission?.()) ?? 'free';
    this.isAskable =
      permission === 'prompt' && offer.sameNetwork && lanRoutes(offer, this.client).length > 0;
    await connectDirect(this.client, {
      fetch: this.options.fetch,
      timeoutMs: this.options.timeoutMs,
      through: mayProbeHouse(permission, offer) ? undefined : 'internet',
      offer,
    });
  }
}
