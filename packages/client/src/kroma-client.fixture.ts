import type { z } from 'zod';
import { User } from './api/accounts';
import { domains } from './api/discover';
import type { Domains } from './core/client';
import { createRoute } from './core/http';
import { createSessionScope } from './core/session';
import { type ClientControls, createKromaClient, type KromaClient } from './kroma-client';

export * from './media.fixture';

interface RecordedCall {
  method: string;
  url: string;
  path: string;
  headers: Headers;
  body: unknown;
}

interface Reply {
  ok?: boolean;
  status?: number;
  json?: unknown;
  text?: string;
}

const BASE = 'http://kroma.test';

/** The session bearer `recordRequest` signs its calls with. */
export const BEARER = 'session-bearer';

/** The URL a `fetch` call names, whichever of its three spellings it was given. */
export function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

/** An account that may only play, unless `over` says otherwise. */
export const signedInUser = (over: Partial<z.input<typeof User>> = {}): User =>
  User.parse({
    id: 'u1',
    email: 'alice@kroma.test',
    username: 'alice',
    permissions: ['playback'],
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
    ...over,
  });

/** A client that has signed in, and so holds the media ticket its byte URLs
 * carry. */
export async function ticketedClient(ticket = 'dev.999.sig') {
  const { client } = recordingClient(() => ({
    json: { token: 'tok', mediaTicket: ticket, user: signedInUser() },
  }));
  await client.accounts.exchangeToken('access-token');
  return client;
}

/** A `KromaClient` over a fetch that records every request and answers with
 * whatever `reply` returns. Responses are schema-parsed, so a test that only
 * cares about the REQUEST lets the parse fail and reads the recorded call. */
export function recordingClient(
  reply?: (url: string, init?: RequestInit) => Reply,
  options?: {
    baseUrl?: string;
    authToken?: string;
    locale?: string;
    userAgent?: string;
    artworkScale?: () => number;
  },
) {
  const calls: RecordedCall[] = [];
  const baseUrl = options?.baseUrl ?? BASE;
  const fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    calls.push({
      method: init?.method ?? 'GET',
      url,
      path: url.startsWith(`${baseUrl}/api`) ? url.slice(`${baseUrl}/api`.length) : url,
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body,
    });
    const r = reply?.(url, init) ?? {};
    const text = r.text ?? (r.json === undefined ? '' : JSON.stringify(r.json));
    return Promise.resolve({
      ok: r.ok ?? true,
      status: r.status ?? 200,
      body: null,
      text: () => Promise.resolve(text),
      json: () => Promise.resolve(text ? JSON.parse(text) : undefined),
      blob: () => Promise.resolve(new Blob([text])),
    } as unknown as Response);
  }) as typeof globalThis.fetch;

  return { client: createKromaClient({ baseUrl: BASE, fetch, ...options }), calls, fetch };
}

/** Run `call` on a client holding {@link BEARER}, swallowing the response-schema
 * rejection a canned reply causes, and hand back the request it made. */
export async function recordRequest(
  call: (client: KromaClient) => unknown,
  reply?: (url: string, init?: RequestInit) => Reply,
): Promise<RecordedCall> {
  const { client, calls } = recordingClient(reply, { authToken: BEARER });
  await Promise.resolve(call(client)).catch(() => undefined);
  const first = calls[0];
  if (!first) {
    throw new Error('no request was made');
  }
  return first;
}

type PartialNamespace<T> = {
  [K in keyof T]?: T[K] extends (...args: never[]) => unknown ? T[K] : PartialNamespace<T[K]>;
};

/** The namespaces a test chooses to implement, each as far as it needs to go. */
export type PartialClient = { [D in keyof Domains]?: PartialNamespace<Domains[D]> };

const unprovided = (path: string) => () => {
  throw new Error(`fakeClient: ${path} was called, and this test did not provide it`);
};

function stubbed(name: string, provided: object): object {
  return new Proxy(provided, {
    get(target, key) {
      if (typeof key !== 'string') {
        return Reflect.get(target, key);
      }
      const member: unknown = Reflect.get(target, key);
      if (member === undefined) {
        return unprovided(`${name}.${key}`);
      }
      if (typeof member === 'object' && member !== null) {
        return stubbed(`${name}.${key}`, member);
      }
      return member;
    },
  });
}

/** A client for a test that exercises part of one: the namespaces given are used
 * as they are, and reaching for anything else throws by name. Whole, so it needs
 * no cast at the call site. */
export function fakeClient(parts: PartialClient = {}): KromaClient {
  const namespaces = Object.fromEntries(
    Object.keys(domains).map((name) => [
      name,
      stubbed(name, (parts as Record<string, object | undefined>)[name] ?? {}),
    ]),
  );
  const controls: ClientControls = {
    baseUrl: BASE,
    route: createRoute(BASE),
    session: createSessionScope(),
    locale: undefined,
    setAuthToken: () => undefined,
    setRefreshHandler: () => undefined,
    refreshSession: () => Promise.resolve(undefined),
    setLocale: () => undefined,
    hasAuth: false,
    sessionToken: undefined,
    authHeaders: () => ({}),
    fetch: (...args) => globalThis.fetch(...args),
  };
  return Object.assign(namespaces as unknown as Domains, controls);
}
