import { Health } from '@kromatv/client/media';
import { z } from 'zod';

// Anything on the network can answer, so the answer is checked. Only `status` is required: an
// older server lacks the rest.
export const HealthProbe = Health.partial().extend({ status: z.string() });
export type HealthProbe = z.infer<typeof HealthProbe>;

/** A server that answered, under the URL it was asked on. */
export interface LiveServer {
  url: string;
  body: HealthProbe;
}

/** How a list of hosts is probed: every host at once unless `concurrency` bounds it. */
export interface ProbeOptions {
  fetch: typeof globalThis.fetch;
  timeoutMs: number;
  concurrency?: number;
}

/** The origin `base` answers from. The final URL decides, not the requested
 * one: fetch follows an http-to-https redirect, which would otherwise file a
 * TLS server under `http://`. */
export async function probeFinalOrigin(
  fetchFn: typeof globalThis.fetch,
  base: string,
  timeoutMs: number,
): Promise<string | null> {
  const answer = await askHealth(fetchFn, base, timeoutMs);
  return answer && (originOf(answer.url) ?? base);
}

/** One bounded `/api/health` on `base`, validated, or null for a host that is
 * not a KROMA server answering in time. Sends no credential. */
export async function probeHealth(
  fetchFn: typeof globalThis.fetch,
  base: string,
  timeoutMs: number,
): Promise<HealthProbe | null> {
  const answer = await askHealth(fetchFn, base, timeoutMs);
  return answer?.body ?? null;
}

/** The first of `urls` to answer as a server, or null once all have failed to. */
export function raceForServer(urls: string[], options: ProbeOptions): Promise<string | null> {
  return new Promise((resolve) => {
    let found = false;
    const race = async (url: string) => {
      if (!found && (await probeHealth(options.fetch, url, options.timeoutMs))) {
        found = true;
        resolve(url);
      }
    };
    void visitAll(urls, race, options.concurrency).then(() => resolve(null));
  });
}

/** Every one of `urls` that answers as a server, in the order they were given. */
export async function probeAll(urls: string[], options: ProbeOptions): Promise<LiveServer[]> {
  const slots: Array<LiveServer | null> = urls.map(() => null);
  const probe = async (url: string, index: number) => {
    const body = await probeHealth(options.fetch, url, options.timeoutMs);
    slots[index] = body && { url, body };
  };
  await visitAll(urls, probe, options.concurrency);
  return slots.filter((hit) => hit !== null);
}

async function visitAll(
  urls: string[],
  visit: (url: string, index: number) => Promise<void>,
  concurrency = urls.length,
): Promise<void> {
  const queue = urls.map((url, index) => ({ url, index }));
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      await visit(next.url, next.index);
    }
  };
  const workers = Math.max(1, Math.min(concurrency, urls.length));
  await Promise.all(Array.from({ length: workers }, worker));
}

async function askHealth(
  fetchFn: typeof globalThis.fetch,
  base: string,
  timeoutMs: number,
): Promise<LiveServer | null> {
  const ctrl = new AbortController();
  // In `finally`, or a sweep leaves 253 timers behind.
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${base}/api/health`, { signal: ctrl.signal });
    const body = res.ok ? HealthProbe.safeParse(await res.json()) : undefined;
    return body?.data?.status === 'ok' ? { url: res.url, body: body.data } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function originOf(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    return stripTrailingSlash(new URL(url).origin);
  } catch {
    return null;
  }
}

export function stripTrailingSlash(url: string): string {
  return url.replace(/(^|[^/])\/+$/, '$1');
}
