import { describe, expect, it, vi } from 'vitest';
import { signedJwt } from './jwt';
import { decode, pem } from './pem.fixture';

describe('signedJwt', () => {
  it('sends the header and the claims as they are, and keeps the key inside', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ]);
    const key = await pem(pair.privateKey);
    const imported = vi.spyOn(crypto.subtle, 'importKey');

    const token = await signedJwt({ header: { alg: 'ES256', kid: 'K' }, claims: { iat: 1 } }, key);

    const [header = '', claims = '', signature = ''] = token.split('.');
    expect(decode(header)).toEqual({ alg: 'ES256', kid: 'K' });
    expect(decode(claims)).toEqual({ iat: 1 });
    expect(Buffer.from(signature, 'base64url')).toHaveLength(64);
    expect(imported.mock.calls[0]?.[3]).toBe(false);
  });
});
