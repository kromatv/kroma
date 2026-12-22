import { describe, expect, it } from 'vitest';
import { b64url, fromB64urlOrNull } from './base64url';

describe('fromB64urlOrNull', () => {
  it('reads back what b64url wrote', () => {
    const bytes = new Uint8Array([0, 250, 251, 252, 253, 254, 255]);

    expect(fromB64urlOrNull(b64url(bytes))).toEqual(bytes);
  });

  it.each([
    [0, ''],
    [1, '_w'],
    [2, '__8'],
    [3, '____'],
    [4, '_____w'],
  ])('writes %i bytes without padding and reads them back', (length, text) => {
    const bytes = new Uint8Array(length).fill(0xff);

    expect(b64url(bytes)).toBe(text);
    expect(fromB64urlOrNull(text)).toEqual(bytes);
  });

  it('answers null for text that is not base64url', () => {
    expect(fromB64urlOrNull('not*base64')).toBeNull();
  });
});
