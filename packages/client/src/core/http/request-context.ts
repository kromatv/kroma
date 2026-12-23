import type { z } from 'zod';
import type { AppIdentity } from './app-version';
import { concurrencyGate } from './concurrency';
import {
  type CallArguments,
  type CallOptions,
  callOf,
  rawInit,
  readInit,
  type ResponseSchema,
  targetOf,
  uploadInit,
  writeInit,
} from './request-call';
import type { PathArgs } from './request-options';
import { createTransport, type Transport, type TransportConfig } from './transport';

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

type Upload = RequestContext['upload'];

type InitOf = (options?: CallOptions) => RequestInit;

function verbs(transport: Transport) {
  const underPolicy = concurrencyGate();
  return (initOf: InitOf): Verb => {
    function call<const P extends string, S extends ResponseSchema>(
      path: P,
      response: S,
      ...args: PathArgs<P>
    ): Promise<z.output<S>>;
    function call<const P extends string>(path: P, ...args: PathArgs<P>): Promise<void>;
    function call(path: string, ...rest: CallArguments): Promise<unknown> {
      const asked = callOf(path, rest);
      const init = initOf(asked.options);
      const key = `${init.method ?? 'GET'} ${asked.target}`;
      return underPolicy(key, asked.options, (signal) =>
        transport.decoded(asked, { ...init, signal }),
      );
    }
    return call;
  };
}

function uploader(transport: Transport): Upload {
  function upload<const P extends string, S extends ResponseSchema>(
    path: P,
    file: Blob,
    response: S,
    ...args: PathArgs<P>
  ): Promise<z.output<S>>;
  function upload<const P extends string>(path: P, file: Blob, ...args: PathArgs<P>): Promise<void>;
  function upload(path: string, file: Blob, ...rest: CallArguments): Promise<unknown> {
    const asked = callOf(path, rest);
    return transport.decoded(asked, uploadInit(file, asked.options));
  }
  return upload;
}

/** What every domain module calls the server through: path templates over the
 * shared transport, under each call's concurrency policy. */
export function createRequestContext(config: TransportConfig): RequestContext {
  const { route, fetchFn, artworkScale, mediaTicket, setMediaTicket } = config;
  const transport = createTransport(config);
  const verb = verbs(transport);
  const raw = (template: string, options?: CallOptions) =>
    transport.checked(targetOf(template, options), rawInit(options), options);
  return {
    get baseUrl() {
      return route.artwork();
    },
    artworkScale,
    mediaTicket,
    setMediaTicket,
    url: (template, ...args) => `${route.media()}/api${targetOf(template, args[0])}`,
    get: verb(readInit),
    post: verb((options) => writeInit('POST', options)),
    put: verb((options) => writeInit('PUT', options)),
    patch: verb((options) => writeInit('PATCH', options)),
    delete: verb((options) => writeInit('DELETE', options)),
    upload: uploader(transport),
    blob: async (template, ...args) => (await raw(template, args[0])).blob(),
    text: async (template, ...args) => (await raw(template, args[0])).text(),
    send: (template, ...args) =>
      transport.send(targetOf(template, args[0]), rawInit(args[0]), args[0]),
    external: (absolute) => fetchFn(absolute),
  };
}
