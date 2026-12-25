/** `key` as the PEM file a store hands out. */
export async function pem(key: CryptoKey): Promise<string> {
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', key)).toString('base64');
  const lines = der.match(/.{1,64}/g) ?? [];
  return ['-----BEGIN PRIVATE KEY-----', ...lines, '-----END PRIVATE KEY-----'].join('\n');
}

/** What one part of a token says. */
export const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
