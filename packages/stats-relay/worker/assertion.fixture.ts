import { b64url } from '@kromatv/relay-grant';

const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

export const TEAM = 'kroma.cloudflareaccess.com';
export const AUD = 'a'.repeat(64);
export const KID = 'kid-1';

const encoded = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

export function keypair() {
  return crypto.subtle.generateKey(
    { ...RS256, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['sign', 'verify'],
  );
}

/** The document a team publishes its signing keys in. */
export async function published(pair: CryptoKeyPair, kid = KID) {
  const { n, e } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { keys: [{ kid, kty: 'RSA', n, e, alg: 'RS256' }] };
}

/** What an administrator's assertion says at `nowMs`. */
export function claims(nowMs: number, overrides: Record<string, unknown> = {}) {
  const nowSecs = Math.floor(nowMs / 1000);
  return {
    aud: [AUD],
    iss: `https://${TEAM}`,
    exp: nowSecs + 600,
    iat: nowSecs,
    email: 'owner@kroma.tv',
    ...overrides,
  };
}

const SIGNED_BY_KID = { alg: 'RS256', kid: KID, typ: 'JWT' };

/** `said` under `header`, signed by `pair`. */
export async function assertionOf(
  pair: CryptoKeyPair,
  said: unknown,
  header: unknown = SIGNED_BY_KID,
) {
  const signed = `${b64url(encoded(header))}.${b64url(encoded(said))}`;
  const signature = await crypto.subtle.sign(
    RS256,
    pair.privateKey,
    new TextEncoder().encode(signed),
  );
  return `${signed}.${b64url(signature)}`;
}
