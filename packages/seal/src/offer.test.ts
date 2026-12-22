import { describe, expect, it } from 'vitest';
import vectors from '../vectors.json';
import { fromB64url } from './base64url';
import { offerSeal } from './offer';

const SEED = fromB64url(vectors.seed);

describe('offering a seal', () => {
  it('derives the published X-Wing public key from the seed', () => {
    expect(offerSeal(SEED, 'push').publicKey).toBe(vectors.publicKey);
  });

  it('reaches the key the server derived from its own half', () => {
    const offer = offerSeal(SEED, 'push');

    expect(offer.accept(vectors.ciphertext)).toEqual(vectors.key);
  });

  it('reaches another key once the ciphertext changed on the way', () => {
    const ciphertext = `A${vectors.ciphertext.slice(1)}`;

    expect(offerSeal(SEED, 'push').accept(ciphertext)).not.toEqual(vectors.key);
  });

  it.each(['', 'AAAA', 'not*base64'])('refuses %j, which is no ciphertext', (text) => {
    expect(() => offerSeal(SEED, 'push').accept(text)).toThrow();
  });

  it('refuses a seed that is not 32 bytes', () => {
    expect(() => offerSeal(new Uint8Array(16), 'push')).toThrow();
  });
});
