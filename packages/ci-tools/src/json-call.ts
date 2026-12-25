import { setTimeout as delay } from 'node:timers/promises';

const ATTEMPTS = 4;
const BACKOFF_MS = 2000;
const MAX_BODY = 4 * 1024 * 1024;

/** The network, or what stands in for it in a test. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** A request to a JSON API. `init` is asked again for each attempt, so a retry is signed anew. */
export interface JsonCall {
  url: string;
  init: () => Promise<RequestInit>;
  retryable: (status: number) => boolean;
}

/** What the API answered, whatever its status. */
export interface JsonAnswer {
  ok: boolean;
  status: number;
  body: unknown;
}

/** A refusal from an API, with its HTTP status and the API's own words. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    request: string,
  ) {
    super(`${request} answered ${status}: ${detail}`);
  }
}

async function readBody(res: Response, host: string): Promise<unknown> {
  const text = await res.text();
  if (text.length > MAX_BODY) {
    throw new Error(`${host} answered ${text.length} bytes, more than ${MAX_BODY}`);
  }
  return text ? JSON.parse(text) : {};
}

/** Sends `call`, four times at most while the answer is one it says to retry. */
export async function jsonCall(fetcher: Fetch, call: JsonCall, attempt = 1): Promise<JsonAnswer> {
  const res = await fetcher(call.url, await call.init());
  const body = await readBody(res, new URL(call.url).host);
  if (res.ok || attempt >= ATTEMPTS || !call.retryable(res.status)) {
    return { ok: res.ok, status: res.status, body };
  }
  await delay(BACKOFF_MS * 2 ** (attempt - 1));
  return jsonCall(fetcher, call, attempt + 1);
}
