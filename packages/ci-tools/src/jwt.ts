const ALGORITHMS = {
  ES256: {
    key: { name: 'ECDSA', namedCurve: 'P-256' },
    signature: { name: 'ECDSA', hash: 'SHA-256' },
  },
  RS256: {
    key: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    signature: { name: 'RSASSA-PKCS1-v1_5' },
  },
} as const;

/** A token to sign: `alg` names the algorithm, the rest of the header goes out as it is. */
export interface Jwt {
  header: { alg: keyof typeof ALGORITHMS; [name: string]: string };
  claims: Record<string, string | number>;
}

const base64url = (bytes: Uint8Array | string) => Buffer.from(bytes).toString('base64url');

function pkcs8(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem.replaceAll(/-----[A-Z ]+-----/g, '').replaceAll(/\s+/g, '');
  return new Uint8Array(Buffer.from(body, 'base64'));
}

/** `token` signed with the PKCS#8 `privateKey`, in its compact form. */
export async function signedJwt(token: Jwt, privateKey: string): Promise<string> {
  const { key, signature } = ALGORITHMS[token.header.alg];
  const signer = await crypto.subtle.importKey('pkcs8', pkcs8(privateKey), key, false, ['sign']);
  const input = [token.header, token.claims].map((p) => base64url(JSON.stringify(p))).join('.');
  const signed = await crypto.subtle.sign(signature, signer, new TextEncoder().encode(input));
  return `${input}.${base64url(new Uint8Array(signed))}`;
}
