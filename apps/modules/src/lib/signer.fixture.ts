import { generateKeyPairSync, sign } from 'node:crypto';
import { hexFromSri, publicKeyText, signedMessage } from '@kromatv/registry';

export const INTEGRITY = `sha256-${btoa(String.fromCodePoint(...Array.from({ length: 32 }, () => 0xab)))}`;

export function signer() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const key = publicKeyText(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
  return {
    key,
    signature: (id: string, version: string) => ({
      publicKey: key,
      value: sign(null, signedMessage(id, version, hexFromSri(INTEGRITY)), privateKey).toString(
        'base64',
      ),
    }),
  };
}
