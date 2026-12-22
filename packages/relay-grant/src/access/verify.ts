import { fromB64urlOrNull } from '@kromatv/seal';
import { z } from 'zod';
import type { AccessConfig } from './config';
import { type Jwk, keysOf, type Lookup } from './keys';

const CLOCK_SKEW_SECS = 60;
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

const Header = z.object({ alg: z.literal('RS256'), kid: z.string().nonempty() });

const Claims = z.object({
  aud: z.union([z.string(), z.array(z.string())]),
  iss: z.string().nonempty(),
  exp: z.int(),
  nbf: z.int().optional(),
  email: z.string().optional(),
});
type Claims = z.infer<typeof Claims>;

export type Verdict =
  | { ok: true; email: string }
  | { ok: false; status: 401 | 403 | 503; reason: string };

type Refused = Extract<Verdict, { ok: false }>;

const refused = (reason: string, status: Refused['status'] = 401): Refused => ({
  ok: false,
  status,
  reason,
});

function jsonPart(part: string | undefined): unknown {
  const bytes = fromB64urlOrNull(part ?? '');
  try {
    return bytes && JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

async function isSignedBy({ n, e }: Jwk, token: string): Promise<boolean> {
  const end = token.lastIndexOf('.');
  const signature = fromB64urlOrNull(token.slice(end + 1));
  if (!signature) {
    return false;
  }
  const jwk = { kty: 'RSA', n, e, alg: 'RS256', ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, RS256, false, ['verify']);
  const signed = new TextEncoder().encode(token.slice(0, end));
  return crypto.subtle.verify(RS256.name, key, signature, signed);
}

const CHECKS: readonly {
  reason: string;
  holds: (claims: Claims, config: AccessConfig, nowSecs: number) => boolean;
}[] = [
  {
    reason: 'assertion is for another application',
    holds: ({ aud }, config) => [aud].flat().includes(config.aud),
  },
  {
    reason: 'assertion is from another team',
    holds: ({ iss }, { teamDomain }) => iss === `https://${teamDomain}`,
  },
  { reason: 'expired', holds: ({ exp }, _, now) => exp + CLOCK_SKEW_SECS >= now },
  { reason: 'not yet valid', holds: ({ nbf = 0 }, _, now) => nbf - CLOCK_SKEW_SECS <= now },
];

function admitted(token: string, config: AccessConfig, nowMs: number): Verdict {
  const claims = Claims.safeParse(jsonPart(token.split('.')[1]));
  if (!claims.success) {
    return refused('unexpected assertion claims');
  }
  const now = Math.floor(nowMs / 1000);
  const failed = CHECKS.find(({ holds }) => !holds(claims.data, config, now));
  if (failed) {
    return refused(failed.reason);
  }
  const email = claims.data.email?.trim().toLowerCase() ?? '';
  return config.emails.includes(email)
    ? { ok: true, email }
    : refused('not an administrator of this service', 403);
}

/**
 * Verifies one Access assertion against the team's published keys and the
 * configured audience, and checks that the identity it names is allowed here.
 *
 * Every failure is a plain verdict rather than a throw, so a route can answer
 * without learning which of the checks it was.
 */
export async function verify(
  token: string,
  config: AccessConfig,
  lookup: Lookup,
): Promise<Verdict> {
  const header = Header.safeParse(jsonPart(token.split('.')[0]));
  if (!header.success) {
    return refused('unexpected assertion header');
  }
  const keys = await keysOf(config.teamDomain, lookup);
  if (!keys) {
    return refused('cannot reach the identity provider', 503);
  }
  const key = keys.find(({ kid }) => kid === header.data.kid);
  if (!key) {
    return refused('unknown signing key');
  }
  return (await isSignedBy(key, token))
    ? admitted(token, config, lookup.nowMs)
    : refused('bad signature');
}
