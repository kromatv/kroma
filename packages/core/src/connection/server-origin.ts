import { probeFinalOrigin, stripTrailingSlash } from './health-probe';

export interface ResolvedOrigin {
  url: string;
  secure: boolean;
}

/** Resolves which scheme a typed address actually speaks: an address without
 * one is probed https first; an explicit scheme is honoured as typed. Null
 * means nothing answered, which is not the same as insecure. */
export async function resolveServerOrigin(
  address: string,
  opts: { fetch?: typeof globalThis.fetch; timeoutMs?: number; port?: number } = {},
): Promise<ResolvedOrigin | null> {
  const fetchFn = opts.fetch ?? globalThis.fetch?.bind(globalThis);
  const typed = stripTrailingSlash(address.trim());
  if (!fetchFn || !typed) {
    return null;
  }
  // Asked at the same time and chosen by rank: the standard port wins even when 4040 answers
  // first.
  const reached = await Promise.all(
    originCandidates(typed, opts.port ?? 4040).map((url) =>
      probeFinalOrigin(fetchFn, url, opts.timeoutMs ?? 2500),
    ),
  );
  const url = reached.find((origin) => origin !== null);
  return url ? { url, secure: url.toLowerCase().startsWith('https://') } : null;
}

// Best first. A scheme or a port that was typed is never changed, and 4040 is where this server
// really listens.
function originCandidates(typed: string, defaultPort: number): string[] {
  const hasPort = /^(?:https?:\/\/)?[^/]*:\d+(?:\/|$)/i.test(typed);
  const addresses = hasPort ? [typed] : [typed, `${typed}:${defaultPort}`];
  return /^https?:\/\//i.test(typed)
    ? addresses
    : addresses.flatMap((at) => [`https://${at}`, `http://${at}`]);
}
