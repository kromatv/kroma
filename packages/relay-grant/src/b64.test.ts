import { describe, expect, it } from 'vitest';
import { b64url, fromB64urlOrNull } from './b64';

describe('fromB64urlOrNull', () => {
  it('reads back what b64url wrote', () => {
    const bytes = new Uint8Array([0, 250, 251, 252, 253, 254, 255]);

    expect(fromB64urlOrNull(b64url(bytes))).toEqual(bytes);
  });

  it('answers null for text that is not base64url', () => {
    expect(fromB64urlOrNull('not*base64')).toBeNull();
  });
});
