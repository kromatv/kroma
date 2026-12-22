import { b64url } from '@kromatv/seal';

export const TEAM = 'kroma.cloudflareaccess.com';
export const AUD = 'a'.repeat(64);
export const OWNER = 'owner@kroma.tv';
export const SETTINGS = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: OWNER };

const RSA = {
  name: 'RSASSA-PKCS1-v1_5',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
};

/** A stand-in for Cloudflare Access: what it publishes, and the assertions it signs. */
export interface Team {
  certs: typeof fetch;
  sign(claims: Record<string, unknown>): Promise<string>;
}

const encoded = (value: unknown) => b64url(new TextEncoder().encode(JSON.stringify(value)));

/** A `fetch` that answers `document` to everything. */
export function serving(document: unknown, status = 200): typeof fetch {
  return async () => new Response(JSON.stringify(document), { status });
}

/** A team with one RSA key, published and signed with as `kid-1`. */
export async function team(): Promise<Team> {
  const pair = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
  const { n, e } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return {
    certs: serving({ keys: [{ kid: 'kid-1', kty: 'RSA', n, e }] }),
    async sign(claims) {
      const signed = `${encoded({ alg: 'RS256', kid: 'kid-1' })}.${encoded(claims)}`;
      const bytes = new TextEncoder().encode(signed);
      return `${signed}.${b64url(await crypto.subtle.sign(RSA.name, pair.privateKey, bytes))}`;
    },
  };
}

/** The claims of an assertion that lets the owner in at `nowMs`. */
export function ownerClaims(nowMs: number) {
  const now = Math.floor(nowMs / 1000);
  return { aud: [AUD], iss: `https://${TEAM}`, exp: now + 600, email: OWNER };
}
