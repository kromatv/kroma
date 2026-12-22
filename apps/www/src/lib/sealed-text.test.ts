import { describe, expect, it } from 'vitest';
import { sealedText } from './sealed-text';

describe('sealedText', () => {
  it('writes as many letters as it is asked for', () => {
    expect(sealedText(7, 40)).toMatch(/^[A-Za-z0-9+/]{40}$/);
  });

  it('writes the same letters again for the same seed, and others for another', () => {
    const first = sealedText(7, 40);

    expect(sealedText(7, 40)).toBe(first);
    expect(sealedText(8, 40)).not.toBe(first);
  });
});
