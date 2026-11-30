import { describe, expect, it } from 'vitest';
import { sriFromHex } from './build.ts';
import { RegistryArtifact } from './documents/index.ts';
import {
  ArtifactSignature,
  hexFromSri,
  publicKeyText,
  signedMessage,
  verifySignature,
} from './signature.ts';
import { base64 } from './text.ts';

const SHA = 'ab'.repeat(32);

async function signer() {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return {
    key: publicKeyText(raw),
    sign: async (message: Uint8Array) =>
      base64(
        new Uint8Array(
          await crypto.subtle.sign({ name: 'Ed25519' }, pair.privateKey, Uint8Array.from(message)),
        ),
      ),
  };
}

describe('artifact signatures', () => {
  it('verifies a signature over the id, the version and the digest', async () => {
    const author = await signer();
    const message = signedMessage('tv.acme.notes', '0.2.0', SHA);

    const signature = ArtifactSignature.parse({
      publicKey: author.key,
      value: await author.sign(message),
    });

    expect(await verifySignature(signature, message)).toBe(true);
  });

  it('refuses the same signature for another version or another key', async () => {
    const author = await signer();
    const other = await signer();
    const value = await author.sign(signedMessage('tv.acme.notes', '0.2.0', SHA));

    const moved = await verifySignature(
      { publicKey: author.key, value },
      signedMessage('tv.acme.notes', '0.3.0', SHA),
    );
    const borrowed = await verifySignature(
      { publicKey: other.key, value },
      signedMessage('tv.acme.notes', '0.2.0', SHA),
    );

    expect([moved, borrowed]).toEqual([false, false]);
  });

  it('reads the digest back out of an integrity', () => {
    expect(hexFromSri(sriFromHex(SHA) ?? '')).toBe(SHA);
  });

  it('keeps a signature on a registry artifact and refuses a malformed one', () => {
    const artifact = {
      url: 'https://x.test/a.kmod',
      size: 1,
      integrity: sriFromHex(SHA),
      signature: { publicKey: `ed25519-${'A'.repeat(43)}=`, value: `${'B'.repeat(86)}==` },
    };

    expect(RegistryArtifact.parse(artifact).signature).toEqual(artifact.signature);
    expect(
      RegistryArtifact.safeParse({ ...artifact, signature: { publicKey: 'rsa-x', value: 'y' } })
        .success,
    ).toBe(false);
  });
});
