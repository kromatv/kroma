import { describe, expect, it } from 'vitest';
import { isSigned, sign, signingKey } from './identity';
import { mintPass } from './pass';
import { VECTORS } from './test-support';

const { issuer, relay, server, pass, usage } = VECTORS;

describe('signatures', () => {
  it('mints the pass the Rust side reads', async () => {
    const key = await signingKey(issuer.seed);

    const minted = await mintPass(key, {
      licence: pass.lic,
      server: server.public,
      bps: pass.bps,
      hosts: [],
      now: pass.iat,
    });

    expect(minted).toBe(pass.text);
  });

  it('keeps the signing key where nothing can read it back', async () => {
    expect((await signingKey(issuer.seed)).extractable).toBe(false);
  });

  it('checks the traffic report the Rust side signs', async () => {
    const signed = {
      publicKey: relay.public,
      purpose: 'usage',
      text: usage.payload,
      signature: usage.signature,
    } as const;

    expect(await isSigned(signed)).toBe(true);
    expect(await isSigned({ ...signed, purpose: 'plus' })).toBe(false);
    expect(await isSigned({ ...signed, text: `${usage.payload} ` })).toBe(false);
    expect(await isSigned({ ...signed, publicKey: server.public })).toBe(false);
  });

  it('calls a malformed key or signature a no', async () => {
    const key = await signingKey(issuer.seed);
    const signature = await sign(key, 'pass', 'text');
    const signed = { publicKey: issuer.public, purpose: 'pass', text: 'text', signature } as const;

    expect(await isSigned(signed)).toBe(true);
    expect(await isSigned({ ...signed, publicKey: 'AAAA' })).toBe(false);
    expect(await isSigned({ ...signed, publicKey: '!' })).toBe(false);
    expect(await isSigned({ ...signed, signature: '!' })).toBe(false);
  });
});
