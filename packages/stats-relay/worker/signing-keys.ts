import { z } from 'zod';

const JWKS_TTL_MS = 60 * 60 * 1000;

const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

const Jwk = z.object({
  kid: z.string().nonempty(),
  kty: z.literal('RSA'),
  n: z.string().nonempty(),
  e: z.string().nonempty(),
  alg: z.string().optional(),
});

type Jwk = z.infer<typeof Jwk>;

const Jwks = z.object({ keys: z.array(Jwk).min(1) });

let cache: { at: number; domain: string; keys: Jwk[] } | null = null;

/** The keys the team signs with, asked at most once an hour, or `null` when they
 * cannot be read. */
export async function keysFor(
  teamDomain: string,
  now: number,
  fetcher: typeof fetch,
): Promise<Jwk[] | null> {
  if (cache?.domain === teamDomain && now - cache.at < JWKS_TTL_MS) {
    return cache.keys;
  }
  const res = await fetcher(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) {
    return null;
  }
  // A 200 carrying something that is not JSON is the identity provider being
  // unreachable in a different costume, not a reason to throw.
  const document = await res.json().catch(() => null);
  const parsed = Jwks.safeParse(document);
  if (!parsed.success) {
    return null;
  }
  cache = { at: now, domain: teamDomain, keys: parsed.data.keys };
  return parsed.data.keys;
}

/** Forget the cached signing keys. Called between tests; never in production,
 * where the TTL is the only thing that should expire them. */
export function resetKeyCache(): void {
  cache = null;
}

export function importKey({ kty, n, e }: Jwk): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true }, RS256, false, [
    'verify',
  ]);
}
