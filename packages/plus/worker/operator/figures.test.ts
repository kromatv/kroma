import { describe, expect, it } from 'vitest';
import { bytesText, dateText, moneyText, speedText } from './figures';

describe('the figures of the operator page', () => {
  it.each([
    [0, '0 B'],
    [999, '999 B'],
    [1024, '1 kB'],
    [1.253 * 1024 ** 3, '1.25 GB'],
    [2.5 * 1024 ** 4, '2.5 TB'],
    [4000 * 1024 ** 5, '4000 PB'],
  ])('write %i bytes as %s', (bytes, text) => {
    expect(bytesText(bytes)).toBe(text);
  });

  it('write a speed in megabits, and the absence of a limit in words', () => {
    expect(speedText(2_500_000)).toBe('2.5 Mb/s');
    expect(speedText(null)).toBe('no limit');
  });

  it.each([
    [{ amount: 2900, currency: 'eur' }, 'EUR 29.00'],
    [{ amount: 1450, currency: 'chf' }, 'CHF 14.50'],
    [{ amount: 4900, currency: 'jpy' }, 'JPY 4,900'],
  ])('write %o as %s', (money, text) => {
    expect(moneyText(money)).toBe(text);
  });

  it('write a day, and a licence without an end in words', () => {
    expect(dateText(1_800_000_000)).toBe('2027-01-15');
    expect(dateText(null)).toBe('for life');
  });
});
