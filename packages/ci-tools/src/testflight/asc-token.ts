import { signedJwt } from '../jwt';

const LIFETIME_S = 600;

/** An App Store Connect API key, as the `release` environment holds it. */
export interface AscKey {
  keyId: string;
  issuerId: string;
  privateKey: string;
}

/** The ES256 bearer token App Store Connect asks for, valid ten minutes. */
export async function ascToken(key: AscKey, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  const token = {
    header: { alg: 'ES256', kid: key.keyId, typ: 'JWT' },
    claims: { iss: key.issuerId, iat, exp: iat + LIFETIME_S, aud: 'appstoreconnect-v1' },
  } as const;
  return signedJwt(token, key.privateKey);
}

/** The key from `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_PRIVATE_KEY`, or null when one is unset. */
export function readAscKey(env: NodeJS.ProcessEnv = process.env): AscKey | null {
  const { ASC_KEY_ID: keyId, ASC_ISSUER_ID: issuerId, ASC_PRIVATE_KEY: privateKey } = env;
  if (!keyId || !issuerId || !privateKey) {
    return null;
  }
  return { keyId, issuerId, privateKey };
}
