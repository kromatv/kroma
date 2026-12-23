import { z } from 'zod';
import type { CastClientMessage } from '../cast';
import type { ScreenClientMessage } from '../diagnostics';
import type { LanClientMessage } from '../lan';
import type { ServerEvent } from './schemas';

/** Everything a client says up `/api/events`. */
export type ClientMessage = CastClientMessage | ScreenClientMessage | LanClientMessage;

const OPEN = 1;

const Frame = z.object({ type: z.string().nonempty() });

function decodeFrame<E extends { type: string }>(data: string): E | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  return z.validate(Frame, parsed) ? (parsed as E) : null;
}

function closeQuietly(ws: WebSocket | null): void {
  try {
    ws?.close();
  } catch {}
}

export interface KromaEventsOptions<E extends { type: string } = ServerEvent> {
  token?: () => string | undefined;
  refresh?: () => Promise<string | undefined>;
  onEvent?: (event: E) => void;
  onOpen?: () => void;
  onClose?: () => void;
  WebSocketImpl?: typeof WebSocket;
  maxBackoffMs?: number;
  /** How long to wait before re-checking for the session bearer, which a reload
   *  does not have until the stored access token has been exchanged. Defaults
   *  to 150ms. */
  tokenWaitMs?: number;
}

export class KromaEvents<E extends { type: string } = ServerEvent> {
  private readonly url: string;
  private readonly opts: KromaEventsOptions<E>;
  private ws: WebSocket | null = null;
  private closed = false;
  private retry = 0;
  private tokenWaits = 0;
  private refreshSpent = false;
  private refreshedToken: string | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(baseUrl: string, opts: KromaEventsOptions<E> = {}) {
    this.url = `${baseUrl.replace(/^http/i, 'ws').replace(/(^|[^/])\/+$/, '$1')}/api/events`;
    this.opts = opts;
  }

  /** Returns false when the socket isn't open, so the caller can fall back to
   * the HTTP path rather than silently dropping the message. */
  send(message: ClientMessage): boolean {
    const ws = this.ws;
    if (ws?.readyState !== OPEN) {
      return false;
    }
    try {
      ws.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  get open(): boolean {
    return this.ws?.readyState === OPEN;
  }

  connect(): void {
    const WS = this.opts.WebSocketImpl ?? globalThis.WebSocket;
    if (this.closed || !WS) {
      return;
    }
    const token = this.refreshedToken ?? this.opts.token?.();
    if (!token) {
      this.waitForToken();
      return;
    }
    this.tokenWaits = 0;
    this.openSocket(WS, token);
  }

  // A browser can't set headers on a WS handshake, so the bearer rides as a
  // subprotocol the server validates and echoes back (see server ws.rs).
  private openSocket(WS: typeof WebSocket, token: string): void {
    let ws: WebSocket;
    try {
      ws = new WS(this.url, `kroma.session.${token}`);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.refreshedToken = undefined;
    this.ws = ws;
    this.listen(ws);
  }

  private listen(ws: WebSocket): void {
    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.retry = 0;
      this.refreshSpent = false;
      this.opts.onOpen?.();
    };
    ws.onmessage = (event: MessageEvent) => this.receive(event.data);
    ws.onclose = () => {
      this.opts.onClose?.();
      if (opened) {
        this.scheduleReconnect();
      } else {
        this.retryUnopened();
      }
    };
    ws.onerror = () => closeQuietly(ws);
  }

  private receive(data: unknown): void {
    const frame = typeof data === 'string' ? decodeFrame<E>(data) : null;
    if (frame) {
      this.opts.onEvent?.(frame);
    }
  }

  // The server answers an expired bearer with a 401 on the upgrade (ws.rs),
  // which a WebSocket surfaces as a plain close carrying no readable status:
  // closing without ever opening is the only sign the bearer may be at fault.
  private retryUnopened(): void {
    const { refresh } = this.opts;
    if (this.closed || this.refreshSpent || !refresh) {
      this.scheduleReconnect();
      return;
    }
    void this.refreshBearer(refresh);
  }

  private async refreshBearer(refresh: () => Promise<string | undefined>): Promise<void> {
    this.refreshSpent = true;
    let token: string | undefined;
    try {
      token = await refresh();
    } catch {
      token = undefined;
    }
    if (this.closed) {
      return;
    }
    if (!token) {
      this.scheduleReconnect();
      return;
    }
    this.refreshedToken = token;
    this.connect();
  }

  private waitForToken(): void {
    const base = this.opts.tokenWaitMs ?? 150;
    this.timer = this.after(Math.min(base * 2 ** this.tokenWaits, this.maxBackoff));
    this.tokenWaits += 1;
  }

  private scheduleReconnect(): void {
    if (this.closed) {
      return;
    }
    this.timer = this.after(Math.min(1000 * 2 ** this.retry, this.maxBackoff));
    this.retry += 1;
  }

  private get maxBackoff(): number {
    return this.opts.maxBackoffMs ?? 15000;
  }

  private after(delay: number): ReturnType<typeof setTimeout> {
    clearTimeout(this.timer);
    return setTimeout(() => this.connect(), delay);
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.timer);
    closeQuietly(this.ws);
  }
}
