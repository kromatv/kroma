import type { z } from 'zod';
import { throughEdge } from '#site/lib/source';

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 15_000;
const FRESH_TTL = 3600;
const CACHE = 'https://kroma-modules.cache';

const tooLarge = (url: string) => new Error(`${url}: larger than ${MAX_BYTES} bytes`);

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'user-agent': 'kroma-modules-site' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`${url}: HTTP ${res.status}`);
  }
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) {
    throw tooLarge(url);
  }
  const text = await res.text();
  if (text.length > MAX_BYTES) {
    throw tooLarge(url);
  }
  return text;
}

const copiesOf = (url: string) => ({
  fresh: `${CACHE}/community-fresh?url=${encodeURIComponent(url)}`,
  stale: `${CACHE}/community-stale?url=${encodeURIComponent(url)}`,
  maxAge: FRESH_TTL,
});

/** One document of a community registry, parsed by `schema` and read through the
 *  edge cache: fresh for an hour, and the week-old copy when the author's host
 *  fails. Only a document that parsed is kept. Throws when there is neither. */
export async function communityDocument<T>(
  url: string,
  schema: z.ZodType<T>,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<T> {
  const parsed = (text: string) => schema.parse(JSON.parse(text));
  const upstream = async () => JSON.stringify(parsed(await fetchText(url)));
  return parsed(await throughEdge(copiesOf(url), upstream, waitUntil));
}
