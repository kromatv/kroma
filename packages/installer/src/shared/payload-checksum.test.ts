import { describe, expect, it } from 'vitest';
import { payloadChecksum } from './payload-checksum';

describe('payloadChecksum', () => {
  it('is the sum of every payload byte', () => {
    expect(payloadChecksum(Buffer.from([1, 2, 3]))).toBe(6);
    expect(payloadChecksum(Buffer.alloc(0))).toBe(0);
  });

  it('sums bytes rather than characters', () => {
    expect(payloadChecksum(Buffer.from('host::\0', 'utf8'))).toBe(562);
  });
});
