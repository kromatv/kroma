// The JS face of what a native app can do to a television on its own network
// beyond what a page can: a WebSocket that trusts the key a television's own
// certificate carries, and a Wake-on-LAN packet. They are two of the means the
// `WakeReach` in `@kromatv/core` asks a platform for; how each make of
// television is spoken to over them is written there, once.
//
// `requireOptionalNativeModule`, like the beacon beside it: a build without the
// native half gets null rather than a throw, and null IS the capability check.
// A shell with no module has the platform's own WebSocket, as a browser does.

import { type LanSocket, OtherKey, type WakeReach } from '@kromatv/core';
import { type NativeModule, requireOptionalNativeModule } from 'expo';

interface Opened {
  socket: number;
  key: string;
}

declare class LanReachNativeModule extends NativeModule {
  // Resolves with a handle once the device accepted the connection, and the key
  // its certificate carried, empty over plain `ws`.
  open(url: string, key: string | null): Promise<Opened>;
  send(socket: number, text: string): Promise<void>;
  // Rejects, and ends the conversation, when no text frame came in time.
  receive(socket: number, withinMs: number): Promise<string>;
  close(socket: number): Promise<void>;
  magic(mac: string): Promise<void>;
  request?(request: PinnedRequest): Promise<PinnedAnswer>;
}

const native = requireOptionalNativeModule<LanReachNativeModule>('LanReach');

async function open(module: LanReachNativeModule, url: string, key?: string): Promise<LanSocket> {
  const opened = await module.open(url, key ?? null).catch((error: unknown) => {
    throw failureOf(error) === 'otherKey' ? new OtherKey() : error;
  });
  const socket = opened.socket;
  return {
    key: opened.key || undefined,
    send: (text) => module.send(socket, text),
    next: (withinMs) => module.receive(socket, withinMs),
    close: () => {
      void module.close(socket).catch(() => undefined);
    },
  };
}

/** The means of a `WakeReach` only a native app has. */
export type NativeReach = Required<Pick<WakeReach, 'open' | 'magic'>>;

/**
 * This device's reach beyond a page's, or null on a target without the native
 * half. Spread it over `httpReach` and hand the result to `<CastProvider>`.
 */
export function lanReach(): NativeReach | null {
  if (!native) {
    return null;
  }
  const module = native;
  return {
    open: (url, key) => open(module, url, key),
    magic: (mac) => module.magic(mac),
  };
}

/** An HTTPS request to a device on this device's network. */
export interface PinnedRequest {
  url: string;
  method: 'GET' | 'PUT' | 'POST' | 'DELETE';
  headers?: Readonly<Record<string, string>>;
  body?: string;
  key?: string;
  withinMs: number;
}

/** What the device answered, and the key its certificate carries. */
export interface PinnedAnswer {
  status: number;
  body: string;
  key: string;
}

/** Why a request came back with no answer: the device showed another key than
 * the one given, or it could not be reached or read. */
export type PinnedFailure = 'otherKey' | 'unreachable';

/** How a request ended: what the device answered, or why it did not. */
export type PinnedOutcome = { answer: PinnedAnswer } | { failure: PinnedFailure };

function failureOf(error: unknown): PinnedFailure {
  return error instanceof Error && 'code' in error && error.code === 'ERR_OTHER_KEY'
    ? 'otherKey'
    : 'unreachable';
}

/**
 * A way to make an HTTPS request to a private address on this device's network
 * that trusts the key the device's certificate carries, not an authority: the
 * `key` given (`sha256//` and the base64 SHA-256 of its public key), or, left
 * out, whichever key the device shows, which the answer reports. Null on a
 * target whose native half cannot make one.
 */
export function pinnedRequest(): ((request: PinnedRequest) => Promise<PinnedOutcome>) | null {
  const request = native?.request?.bind(native);
  if (!request) {
    return null;
  }
  return (asked) =>
    request(asked).then(
      (answer) => ({ answer }),
      (error: unknown) => ({ failure: failureOf(error) }),
    );
}
