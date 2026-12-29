import { z } from 'zod';
import { KromaApiError, KromaSchemaError } from './api-error';
import { answersOver } from './answers';
import { APP_VERSION_HEADER } from './app-version';
import { readBoundedJson } from './body';
import { type HeldLists, NOT_MODIFIED } from './held-lists';
import type { Call } from './request-call';
import type { RequestOptions } from './request-options';
import { type Route, sendOnRoute } from './route';

export interface TransportConfig {
  route: Route;
  fetchFn: typeof globalThis.fetch;
  artworkScale?: () => number;
  token(): string | undefined;
  /** The sign-in under way, which a request that needs a bearer and has none
   * waits for instead of going out to a certain 401. */
  opening?: () => Promise<unknown> | undefined;
  locale(): string | undefined;
  /** The `X-Kroma-Client` value, `<shell>/<version>`, or nothing to send. */
  app?: string;
  /** Mint a fresh bearer after a 401, or resolve undefined to give up. */
  refresh(): Promise<string | undefined>;
  mediaTicket: () => string | undefined;
  setMediaTicket: (ticket: string | undefined) => void;
  /** Where the lists read under `hold` are kept. */
  held: HeldLists;
  /** Aborts every request this context makes unless the call named its own.
   * A query adapter builds one context per fetch and hands it the runner's
   * signal, so an endpoint needs no signal parameter of its own. */
  signal?: AbortSignal;
}

type Policy = Pick<RequestOptions, 'auth' | 'canonical'>;

export interface Transport {
  /** One request with this context's headers, on the route in use. Never
   *  throws on a non-2xx. */
  send(path: string, init: RequestInit, policy?: Policy): Promise<Response>;
  /** The same, refreshing the bearer once on a 401 and throwing on any other
   *  answer that is not a success. */
  checked(path: string, init: RequestInit, policy?: Policy): Promise<Response>;
  /** The answer read through the call's schema, or nothing when it has none. */
  decoded(call: Call, init: RequestInit): Promise<unknown>;
}

function headersFor(config: TransportConfig, init: RequestInit, auth: Policy['auth']): Headers {
  const headers = new Headers(init.headers);
  const token = auth === 'public' ? undefined : config.token();
  const added = {
    Authorization: token && `Bearer ${token}`,
    'Accept-Language': config.locale(),
    [APP_VERSION_HEADER]: config.app,
  };
  for (const [name, value] of Object.entries(added)) {
    if (value) {
      headers.set(name, value);
    }
  }
  return headers;
}

async function failure(res: Response, path: string, { method = 'GET' }: RequestInit) {
  const body = await readBoundedJson(res, path).catch(() => undefined);
  return new KromaApiError(res.status, `${method} ${path} failed (${res.status})`, body);
}

function dataOf(path: string, answer: z.ZodSafeParseResult<unknown>): unknown {
  if (!answer.success) {
    throw new KromaSchemaError(path, answer.error.issues);
  }
  return answer.data;
}

const isStale = (res: Response, policy: Policy | undefined) =>
  res.status === 401 && policy?.auth !== 'public';

function decodedOver(checked: Transport['checked'], held: HeldLists): Transport['decoded'] {
  return async ({ target, response, options }, init) => {
    const ask = (asked: RequestInit) => checked(target, asked, options);
    if (options?.hold && response instanceof z.ZodArray) {
      const first = options.first?.bind(options);
      return dataOf(target, await held.read({ target, schema: response, init, first }, ask));
    }
    const res = await ask(init);
    return response && dataOf(target, z.safeParse(response, await readBoundedJson(res, target)));
  };
}

function sender(config: TransportConfig): Transport['send'] {
  const { route, fetchFn } = config;
  const answers = answersOver(fetchFn);
  return (path, init, { auth, canonical } = {}) => {
    const headers = headersFor(config, init, auth);
    const signal = init.signal ?? config.signal;
    const sendTo = (base: string, until: AbortSignal | undefined) =>
      fetchFn(`${base}/api${path}`, { ...init, headers, signal: until });
    return canonical
      ? sendTo(route.canonical, signal)
      : sendOnRoute(route, { method: init.method ?? 'GET', signal, answers }, sendTo);
  };
}

function senderOnceSignedIn(config: TransportConfig): Transport['send'] {
  const sendNow = sender(config);
  return (path, init, policy) => {
    const opening = policy?.auth === 'public' || config.token() ? undefined : config.opening?.();
    return opening ? opening.then(() => sendNow(path, init, policy)) : sendNow(path, init, policy);
  };
}

/** The shared transport: auth and locale headers, the 64 MiB body bound, one
 *  silent refresh per 401, and a zod parse of every JSON answer. */
export function createTransport(config: TransportConfig): Transport {
  const send = senderOnceSignedIn(config);

  const checked: Transport['checked'] = async (path, init, policy) => {
    const first = await send(path, init, policy);
    const isRefreshed = isStale(first, policy) && (await config.refresh());
    const res = isRefreshed ? await send(path, init, policy) : first;
    if (!res.ok && res.status !== NOT_MODIFIED) {
      throw await failure(res, path, init);
    }
    return res;
  };

  return { send, checked, decoded: decodedOver(checked, config.held) };
}
