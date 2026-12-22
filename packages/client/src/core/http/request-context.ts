import { z } from 'zod';
import { KromaApiError, KromaSchemaError } from './api-error';
import { APP_VERSION_HEADER, type AppIdentity } from './app-version';
import { readBoundedJson } from './body';
import { type Concurrency, concurrencyGate } from './concurrency';
import { buildPath, type PathParam, type PathParams } from './path';
import { type Query, queryString } from './query';
import { type Route, sendOnRoute } from './route';

export interface KromaClientOptions {
  baseUrl: string;
  /** Whether media URLs follow a direct route in the clear (default off), see `createRoute`. */
  directMedia?: boolean;
  /** Whether artwork URLs follow it too (default: as `directMedia`). */
  directArtwork?: boolean;
  fetch?: typeof globalThis.fetch;
  authToken?: string;
  locale?: string;
  userAgent?: string;
  /** Which app and version this is, sent on every request as `X-Kroma-Client`
   * so the server can tell an app that is too old from one that never said. */
  app?: AppIdentity;
  /** Root-owned artwork quality, read when a URL is minted. */
  artworkScale?: () => number;
}

type ResponseSchema = z.ZodType;

/** What a request carries beyond its path and its response schema: the query,
 * the JSON body, and a `RequestInit` for the rare caller that needs an
 * `AbortSignal` or a one-off header. */
export interface RequestOptions {
  query?: Query;
  body?: unknown;
  /** Extra request headers. A header whose value is undefined is not sent, so a
   * caller passes what it has without building the object conditionally. */
  headers?: Readonly<Record<string, string | undefined>>;
  /** Abort this request. Under `concurrency: 'share'` it is ignored: a shared
   * request belongs to every caller waiting on it, and one walking away must not
   * cancel it for the others. */
  signal?: AbortSignal;
  /** `fetch`'s own `cache` mode. `no-cache` asks the server again even when the
   * browser holds a copy it still thinks fresh. */
  cache?: RequestCache;
  /** What to do when the same request is already in flight. Omitted, requests are
   * independent. `share` hands the in-flight promise to an identical call, which
   * is what a catalogue read wants. `latest` aborts the previous call under the
   * same key before starting this one, which is what a typeahead wants. */
  concurrency?: Concurrency;
  /** How this endpoint is authenticated. `bearer` (the default, so a forgotten
   * flag fails safe) attaches the session token and spends one silent refresh on
   * a 401. `public` sends no `Authorization` at all and never refreshes: it is
   * what a pre-auth handshake needs, and it is why the token exchange cannot
   * recurse. */
  auth?: AuthMode;
  /** Send this to the configured base, never a direct route: what decides
   * whether a direct route is worth taking cannot be asked down that route. */
  canonical?: boolean;
}

export type AuthMode = 'public' | 'bearer';

/** `params` is required exactly when the path template declares one, and its
 * keys are exactly the names the template spells. */
export type PathArgs<P extends string> = [PathParam<P>] extends [never]
  ? [options?: RequestOptions]
  : [options: RequestOptions & { params: PathParams<P> }];

interface Verb {
  <const P extends string, S extends ResponseSchema>(
    path: P,
    response: S,
    ...args: PathArgs<P>
  ): Promise<z.output<S>>;
  <const P extends string>(path: P, ...args: PathArgs<P>): Promise<void>;
}

/** The one way a domain module reaches the server. A path is a template whose
 * parameters the compiler reads off it; a response is a zod schema, and its
 * output type is what the caller gets, so a body the server did not shape never
 * reaches a caller as a lie. */
export interface RequestContext {
  /** The base an image URL is built on. */
  readonly baseUrl: string;
  artworkScale?: () => number;
  /** The absolute URL, for what fetches itself: a `<video>` src, an `<img>`, the
   * native downloader, a link the user opens. */
  url<const P extends string>(path: P, ...args: PathArgs<P>): string;
  /** The credential the media byte routes take in a URL, for the players that
   * cannot send a header. Undefined until a sign-in has handed one over, and
   * against a server too old to mint one. */
  mediaTicket: () => string | undefined;
  /** Adopt the ticket a sign-in answered with, or clear it with `undefined`. The
   * accounts domain calls this; nothing else does. */
  setMediaTicket: (ticket: string | undefined) => void;
  get: Verb;
  post: Verb;
  put: Verb;
  patch: Verb;
  delete: Verb;
  /** Send raw bytes (an avatar, a backup archive) rather than JSON. */
  upload: {
    <const P extends string, S extends ResponseSchema>(
      path: P,
      file: Blob,
      response: S,
      ...args: PathArgs<P>
    ): Promise<z.output<S>>;
    <const P extends string>(path: P, file: Blob, ...args: PathArgs<P>): Promise<void>;
  };
  /** Raw bytes back, for a file download. */
  blob<const P extends string>(path: P, ...args: PathArgs<P>): Promise<Blob>;
  /** A `text/plain` endpoint (the server log tail). */
  text<const P extends string>(path: P, ...args: PathArgs<P>): Promise<string>;
  /** The response itself, for the few endpoints whose STATUS is the answer (a
   * storyboard still being generated answers 202). Never throws on a non-2xx. */
  send<const P extends string>(path: P, ...args: PathArgs<P>): Promise<Response>;
  /** An absolute URL outside this server (a TMDB poster), unauthed. */
  external(url: string): Promise<Response>;
}

export interface TransportConfig {
  route: Route;
  fetchFn: typeof globalThis.fetch;
  artworkScale?: () => number;
  token(): string | undefined;
  locale(): string | undefined;
  /** The `X-Kroma-Client` value, `<shell>/<version>`, or nothing to send. */
  app?: string;
  /** Mint a fresh bearer after a 401, or resolve undefined to give up. */
  refresh(): Promise<string | undefined>;
  mediaTicket: () => string | undefined;
  setMediaTicket: (ticket: string | undefined) => void;
  /** Aborts every request this context makes unless the call named its own.
   * A query adapter builds one context per fetch and hands it the runner's
   * signal, so an endpoint needs no signal parameter of its own. */
  signal?: AbortSignal;
}

const JSON_HEADERS = { 'content-type': 'application/json' };

/** Wrap `fetchFn` so every request it makes carries `ua`. */
export function withUserAgent(
  fetchFn: typeof globalThis.fetch,
  ua: string,
): typeof globalThis.fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('User-Agent', ua);
    return fetchFn(input, { ...init, headers });
  };
}

type AnyOptions = RequestOptions & { params?: Record<string, string | number> };

function headersOf(options?: AnyOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(options?.headers ?? {})) {
    if (value !== undefined) {
      out[name] = value;
    }
  }
  return out;
}

const isSchema = (value: unknown): value is ResponseSchema =>
  typeof value === 'object' && value !== null && '_zod' in value;

function readInit(options?: AnyOptions): RequestInit {
  return { headers: headersOf(options), cache: options?.cache };
}

function split(rest: readonly unknown[]) {
  const [first, second] = rest;
  return isSchema(first)
    ? { response: first, options: second as AnyOptions | undefined }
    : { response: undefined, options: first as AnyOptions | undefined };
}

const resolve = (template: string, options?: AnyOptions) =>
  `${buildPath(template, options?.params)}${queryString(options?.query)}`;

/** The shared transport: path templates, auth and locale headers, the 64 MiB
 * body bound, one silent refresh per 401, and a zod parse of every JSON answer. */
export function createRequestContext(config: TransportConfig): RequestContext {
  const { route, fetchFn } = config;
  const underPolicy = concurrencyGate();
  const fetchPath = (
    path: string,
    init?: RequestInit,
    auth: AuthMode = 'bearer',
    canonical = false,
  ) => {
    const headers = new Headers(init?.headers);
    const token = auth === 'public' ? undefined : config.token();
    const locale = config.locale();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (locale) {
      headers.set('Accept-Language', locale);
    }
    if (config.app) {
      headers.set(APP_VERSION_HEADER, config.app);
    }
    const send = (base: string, signal: AbortSignal | undefined) =>
      fetchFn(`${base}/api${path}`, { ...init, headers, signal });
    const signal = init?.signal ?? config.signal;
    if (canonical) {
      return send(route.canonical, signal ?? undefined);
    }
    return sendOnRoute(route, { method: init?.method ?? 'GET', signal }, send);
  };

  async function checked(
    path: string,
    init?: RequestInit,
    options: { auth?: AuthMode; canonical?: boolean } = {},
    retried = false,
  ): Promise<Response> {
    const auth = options.auth ?? 'bearer';
    const res = await fetchPath(path, init, auth, options.canonical);
    if (res.ok) {
      return res;
    }
    if (res.status === 401 && !retried && auth !== 'public') {
      if (await config.refresh()) {
        return checked(path, init, options, true);
      }
    }
    const body = await readBoundedJson(res, path).catch(() => undefined);
    throw new KromaApiError(
      res.status,
      `${init?.method ?? 'GET'} ${path} failed (${res.status})`,
      body,
    );
  }

  async function decode(
    path: string,
    schema: ResponseSchema | undefined,
    init?: RequestInit,
    options?: AnyOptions,
  ) {
    const res = await checked(path, init, options);
    if (!schema) {
      return undefined;
    }
    const parsed = z.safeParse(schema, await readBoundedJson(res, path));
    if (!parsed.success) {
      throw new KromaSchemaError(path, parsed.error.issues);
    }
    return parsed.data;
  }

  const verb = (method: string) =>
    ((path: string, ...rest: unknown[]) => {
      const { response, options } = split(rest);
      const target = resolve(path, options);
      const body =
        options?.body === undefined
          ? { headers: headersOf(options) }
          : {
              headers: { ...JSON_HEADERS, ...headersOf(options) },
              body: JSON.stringify(options.body),
            };
      return underPolicy(`${method} ${target}`, options, (signal) =>
        decode(target, response, { method, ...body, signal }, options),
      );
    }) as RequestContext['post'];

  return {
    get baseUrl() {
      return route.artwork();
    },
    artworkScale: config.artworkScale,
    url: (template, ...args) => `${route.media()}/api${resolve(template, args[0])}`,
    mediaTicket: config.mediaTicket,
    setMediaTicket: config.setMediaTicket,
    get: ((path: string, ...rest: unknown[]) => {
      const { response, options } = split(rest);
      const target = resolve(path, options);
      return underPolicy(`GET ${target}`, options, (signal) =>
        decode(target, response, { ...readInit(options), signal }, options),
      );
    }) as RequestContext['get'],
    post: verb('POST'),
    put: verb('PUT'),
    patch: verb('PATCH'),
    delete: verb('DELETE'),
    upload: ((path: string, file: Blob, ...rest: unknown[]) => {
      const { response, options } = split(rest);
      return decode(
        resolve(path, options),
        response,
        {
          method: 'POST',
          headers: {
            'content-type': file.type || 'application/octet-stream',
            ...headersOf(options),
          },
          body: file,
          signal: options?.signal,
        },
        options,
      );
    }) as RequestContext['upload'],
    blob: async (template, ...args) =>
      (
        await checked(
          resolve(template, args[0]),
          { headers: headersOf(args[0]), signal: args[0]?.signal },
          args[0],
        )
      ).blob(),
    text: async (template, ...args) =>
      (
        await checked(
          resolve(template, args[0]),
          { headers: headersOf(args[0]), signal: args[0]?.signal },
          args[0],
        )
      ).text(),
    send: (template, ...args) =>
      fetchPath(
        resolve(template, args[0]),
        { headers: headersOf(args[0]), signal: args[0]?.signal },
        args[0]?.auth,
        args[0]?.canonical,
      ),
    external: (absolute) => fetchFn(absolute),
  };
}
