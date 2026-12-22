import { describe, expect, it } from 'vitest';
import { codeFromQr } from './qr-code';

describe('codeFromQr', () => {
  it.each([
    ['https://kroma.test/connect?code=1234', '1234'],
    ['https://kroma.test/connect?from=tv&code=0042&x=1', '0042'],
    [' 1234 ', '1234'],
    ['12345678', '12345678'],
  ])('reads %j as %s', (payload, code) => {
    expect(codeFromQr(payload)).toBe(code);
  });

  it.each([
    ['https://kroma.test/connect?code=123'],
    ['https://kroma.test/connect?barcode=1234'],
    ['123'],
    ['123456789'],
    ['tel:1234'],
    ['1234 5678'],
    [''],
  ])('finds none in %j', (payload) => {
    expect(codeFromQr(payload)).toBeNull();
  });
});
