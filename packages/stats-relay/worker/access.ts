// Who is allowed to see the administrator's numbers.
//
// Cloudflare Access, rather than a bearer token this Worker would have to hold.
// Access signs a short-lived RS256 assertion with a key only Cloudflare has, so
// what is configured here is a team domain, an audience tag and an email list:
// public facts, none of them a credential. The collector still ships no secret,
// which is the property worth keeping.
//
// The verification below is not decoration. An Access policy protects a
// hostname, and this Worker also answers on its `workers.dev` address, which no
// policy covers. Checking the assertion here is what closes that door.

import { fromB64urlOrNull } from '@kromatv/relay-grant';
import { z } from 'zod';
import type { AccessConfig } from './access-config';
import { Claims, refuseClaims } from './claims';
import { importKey, keysFor } from './signing-keys';
import { type Refusal, unauthorized, type Verdict } from './verdict';

const Header = z.object({ alg: z.literal('RS256'), kid: z.string().nonempty() });

function jsonPart(part: string): unknown {
  const bytes = fromB64urlOrNull(part);
  if (!bytes) {
    return null;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

interface Assertion {
  kid: string;
  claims: string;
  signed: string;
  signature: string;
}

function read(token: string | undefined): Assertion | Refusal {
  if (!token) {
    return unauthorized('no access assertion');
  }
  const [header, claims, signature] = token.split('.');
  if (!header || !claims || !signature) {
    return unauthorized('malformed assertion');
  }
  const parsed = Header.safeParse(jsonPart(header));
  return parsed.success
    ? { kid: parsed.data.kid, claims, signed: `${header}.${claims}`, signature }
    : unauthorized('unexpected assertion header');
}

interface Asked {
  nowMs: number;
  fetcher?: typeof fetch;
}

async function signingKey(
  kid: string,
  teamDomain: string,
  { nowMs, fetcher = fetch }: Asked,
): Promise<CryptoKey | Refusal> {
  const keys = await keysFor(teamDomain, nowMs, fetcher);
  if (!keys) {
    return { ok: false, status: 503, reason: 'cannot reach the identity provider' };
  }
  const jwk = keys.find((key) => key.kid === kid);
  return jwk ? importKey(jwk) : unauthorized('unknown signing key');
}

async function refuseSignature(assertion: Assertion, key: CryptoKey): Promise<Refusal | null> {
  const signature = fromB64urlOrNull(assertion.signature);
  if (!signature) {
    return unauthorized('malformed assertion');
  }
  const signed = new TextEncoder().encode(assertion.signed);
  return (await crypto.subtle.verify(key.algorithm.name, key, signature, signed))
    ? null
    : unauthorized('bad signature');
}

function administrator(rawClaims: string, config: AccessConfig, nowMs: number): Verdict {
  const claims = Claims.safeParse(jsonPart(rawClaims));
  if (!claims.success) {
    return unauthorized('unexpected assertion claims');
  }
  const refusal = refuseClaims(claims.data, config, nowMs);
  if (refusal) {
    return refusal;
  }
  const email = claims.data.email?.trim().toLowerCase() ?? '';
  return email && config.emails.includes(email)
    ? { ok: true, email }
    : { ok: false, status: 403, reason: 'not an administrator of this collector' };
}

/**
 * Verify one Access assertion against the team's published keys and the
 * configured audience, and check the identity it names is allowed here.
 *
 * Every failure is a plain verdict rather than a throw, so a route can answer
 * without learning which of the checks it was.
 */
export async function verify(
  token: string | undefined,
  config: AccessConfig,
  asked: Asked,
): Promise<Verdict> {
  const assertion = read(token);
  if ('ok' in assertion) {
    return assertion;
  }
  const key = await signingKey(assertion.kid, config.teamDomain, asked);
  if ('ok' in key) {
    return key;
  }
  return (
    (await refuseSignature(assertion, key)) ?? administrator(assertion.claims, config, asked.nowMs)
  );
}
