import { z } from 'zod';

const JWKS_TTL_MS = 60 * 60 * 1000;

const Jwk = z.object({
  kid: z.string().nonempty(),
  kty: z.literal('RSA'),
  n: z.string().nonempty(),
  e: z.string().nonempty(),
});

const Jwks = z.object({ keys: z.array(Jwk).min(1) });

export type Jwk = z.infer<typeof Jwk>;

/** When a team's keys are asked for, and what asks. */
export interface Lookup {
  nowMs: number;
  fetcher: typeof fetch;
}

let cache: { at: number; domain: string; keys: Jwk[] } | null = null;

/** The keys a team signs its assertions with, kept for an hour, or `null` when the identity
 *  provider cannot be read. */
export async function keysOf(
  teamDomain: string,
  { nowMs, fetcher }: Lookup,
): Promise<Jwk[] | null> {
  if (cache?.domain === teamDomain && nowMs - cache.at < JWKS_TTL_MS) {
    return cache.keys;
  }
  const response = await fetcher(`https://${teamDomain}/cdn-cgi/access/certs`);
  const parsed = response.ok ? Jwks.safeParse(await response.json().catch(() => null)) : null;
  if (!parsed?.success) {
    return null;
  }
  cache = { at: nowMs, domain: teamDomain, keys: parsed.data.keys };
  return parsed.data.keys;
}

/** Forgets the kept keys, between two tests. */
export function resetKeyCache(): void {
  cache = null;
}
