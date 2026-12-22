import type { z } from 'zod';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 512 * 1024;

export interface FetchJsonOptions<T> {
  schema: z.ZodType<T>;
  signal?: AbortSignal | undefined;
  /** What to send with a POST. Left out, the answer is read with a GET. */
  body?: unknown;
}

const sending = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** Reads JSON one of KROMA's services publishes: a deadline, a ceiling on how much of an answer is
 *  read, and `schema` over what it says. */
export async function fetchJson<T>(
  url: string,
  { schema, signal, body: sent }: FetchJsonOptions<T>,
): Promise<T> {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetch(url, {
    ...(sent !== undefined && sending(sent)),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  });
  if (!res.ok) {
    throw new Error(`${url} answered ${res.status}`);
  }
  const body = await res.text();
  if (body.length > MAX_BYTES) {
    throw new Error(`${url} answered with too much`);
  }
  return schema.parse(JSON.parse(body));
}
